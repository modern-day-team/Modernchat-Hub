package service

import (
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"gorm.io/gorm"

	"github.com/modern-day-team/Modernchat-Hub/server/internal/adapter"
	"github.com/modern-day-team/Modernchat-Hub/server/internal/apperr"
	"github.com/modern-day-team/Modernchat-Hub/server/internal/crypto"
	"github.com/modern-day-team/Modernchat-Hub/server/internal/model"
	"github.com/modern-day-team/Modernchat-Hub/server/internal/netguard"
)

// 未指定探测路径时的默认值：主仓库 /api/health + /api/version；SSO /healthz + /api/v1/version。
const (
	DefaultHealthPath  = "/api/health"
	DefaultVersionPath = "/api/version"
)

// AuthNone / AuthBearer 支持的鉴权方式。
const (
	AuthNone   = "none"
	AuthBearer = "bearer"
)

// instanceRepo 消费方定义的窄接口（由 store.InstanceStore 实现），
// 单测可用假仓储驱动全部业务分支而不依赖 MySQL。
type instanceRepo interface {
	List() ([]model.ServiceInstance, error)
	FindByID(id uint) (*model.ServiceInstance, error)
	FindByName(name string) (*model.ServiceInstance, error)
	Create(i *model.ServiceInstance) error
	Save(i *model.ServiceInstance) error
	Delete(id uint) error
	SaveProbeResult(id uint, status string, version *string, checkedAt time.Time) error
}

// adapterResolver 消费方定义的窄接口：只按 kind 解析能力，不暴露注册表的实现机制。
// 由 *adapter.Registry 在组合根注入；单测可用 map 假实现。
type adapterResolver interface {
	Updater(kind string) (adapter.Updater, bool)
	Adminer(kind string) (adapter.Adminer, bool)
}

// auditRepo 审计写入窄接口（由 store.AuditStore 实现）；nil 时跳过落审计（单测/未注入）。
type auditRepo interface {
	Create(a *model.AuditLog) error
}

// InstanceService 服务实例业务：注册/编辑/探测/更新编排的规则唯一归属地。
type InstanceService struct {
	repo         instanceRepo
	box          *crypto.Box
	updates      adapterResolver // 只依赖窄接口，不再绑定 *adapter.Registry 具体实现
	allowPrivate bool            // 允许私网 BaseURL（本地开发）；false 时注册即拒绝
	audit        auditRepo       // 审计写入（可选，组合根注入）
}

// NewInstanceService 构造。
func NewInstanceService(repo instanceRepo, box *crypto.Box, updates adapterResolver, allowPrivate bool) *InstanceService {
	return &InstanceService{repo: repo, box: box, updates: updates, allowPrivate: allowPrivate}
}

// SetAuditRepo 注入审计写入（组合根调用；未注入时写操作不落审计）。
func (s *InstanceService) SetAuditRepo(a auditRepo) { s.audit = a }

// recordAudit 落一条审计；写入失败只告警不阻断业务（审计是旁路，不能因它拖垮管理操作）。
func (s *InstanceService) recordAudit(operator string, operatorID uint, ip, action, targetType string, targetID uint, targetName, detail string) {
	if s.audit == nil {
		return
	}
	if err := s.audit.Create(&model.AuditLog{
			OperatorID: operatorID, Operator: operator, Action: action,
			TargetType: targetType, TargetID: targetID, TargetName: targetName,
			IP: ip, Detail: detail,
		}); err != nil {
		slog.Warn("审计写入失败", "action", action, "err", err.Error())
	}
}

// checkBaseURLPrivate 私网拦截（SSRF）：BaseURL 不得指向内网/回环/链路本地地址，
// 除非显式开启 ALLOW_PRIVATE_TARGETS（本地联调）。fail-closed：解析失败按私网拒绝。
func (s *InstanceService) checkBaseURLPrivate(baseURL string) error {
	if s.allowPrivate || !netguard.HostIsPrivate(baseURL) {
		return nil
	}
	return apperr.ErrPrivateTarget
}

// validate 校验并归一（名称/kind 去空格、BaseURL 可解析、健康路径带前导斜杠）。
// kind 是纯数据：空值归一为 generic，不枚举项目组服务类型（通用型设计原则）。
func validate(kind, name, baseURL, authType, healthPath, versionPath string) (string, string, string, string, string, string, error) {
	kind = strings.TrimSpace(kind)
	if kind == "" {
		kind = model.KindGeneric
	}
	if utf8.RuneCountInString(kind) > 30 {
		return "", "", "", "", "", "", apperr.ErrInvalidInput
	}
	name = strings.TrimSpace(name)
	if name == "" || utf8.RuneCountInString(name) > 30 {
		return "", "", "", "", "", "", apperr.ErrInvalidInput
	}
	baseURL = strings.TrimSpace(baseURL)
	u, err := url.Parse(baseURL)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
		return "", "", "", "", "", "", apperr.ErrBadBaseURL
	}
	if authType != AuthNone && authType != AuthBearer {
		return "", "", "", "", "", "", apperr.ErrAuthType
	}
	healthPath = strings.TrimSpace(healthPath)
	if healthPath == "" {
		healthPath = DefaultHealthPath
	}
	if !strings.HasPrefix(healthPath, "/") {
		healthPath = "/" + healthPath
	}
	versionPath = strings.TrimSpace(versionPath)
	if versionPath == "" {
		versionPath = DefaultVersionPath
	}
	if !strings.HasPrefix(versionPath, "/") {
		versionPath = "/" + versionPath
	}
	// 长度上限与列宽（varchar 按「字符」计）对齐，超长先 400 而不是落库时 500：
	// BaseURL 255 / HealthPath 100 / VersionPath 100 / Note 255（note 由调用方归一后校验）
	if utf8.RuneCountInString(baseURL) > 255 {
		return "", "", "", "", "", "", apperr.ErrBadBaseURL
	}
	if utf8.RuneCountInString(healthPath) > 100 || utf8.RuneCountInString(versionPath) > 100 {
		return "", "", "", "", "", "", apperr.ErrInvalidInput
	}
	return kind, name, baseURL, authType, healthPath, versionPath, nil
}

// validateNote 备注长度校验（列宽 varchar(255)）。
func validateNote(note string) (string, error) {
	note = strings.TrimSpace(note)
	if utf8.RuneCountInString(note) > 255 {
		return "", apperr.ErrInvalidInput
	}
	return note, nil
}

// Create 注册服务实例：唯一性、URL/鉴权校验，bearer 凭据加密落库。
// operator/ip 用于审计落库（组合根从认证中间件与请求上下文传入）。
func (s *InstanceService) Create(kind, name, baseURL, authType, token, healthPath, versionPath string, enabled bool, note, operator string, operatorID uint, ip string) (*model.ServiceInstance, error) {
	kind, name, baseURL, authType, healthPath, versionPath, err := validate(kind, name, baseURL, authType, healthPath, versionPath)
	if err != nil {
		return nil, err
	}
	if err := s.checkBaseURLPrivate(baseURL); err != nil {
		return nil, err
	}
	if _, err := s.repo.FindByName(name); err == nil {
		return nil, apperr.ErrNameTaken
	} else if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}
	var cipher string
	if authType == AuthBearer {
		if token == "" {
			return nil, apperr.ErrInvalidInput
		}
		if cipher, err = s.box.Seal(token); err != nil {
			return nil, err
		}
	}
	note, err = validateNote(note)
	if err != nil {
		return nil, err
	}
	inst := &model.ServiceInstance{
		Kind:            kind,
		Name:            name,
		BaseURL:         baseURL,
		AuthType:        authType,
		TokenCiphertext: cipher,
		HealthPath:      healthPath,
		VersionPath:     versionPath,
		Enabled:         enabled,
		Note:            note,
		LastStatus:      "unknown",
	}
	if err := s.repo.Create(inst); err != nil {
		// 名称唯一索引兜底并发场景（TranslateError 已把方言错误转 ErrDuplicatedKey）
		if errors.Is(err, gorm.ErrDuplicatedKey) {
			return nil, apperr.ErrNameTaken
		}
		return nil, err
	}
	inst.FillHasToken()
	s.recordAudit(operator, operatorID, ip, "create_instance", "instance", inst.ID, inst.Name, "注册服务实例")
	return inst, nil
}

// Update 编辑实例：token 传空表示保持原凭据不变。
func (s *InstanceService) Update(id uint, kind, name, baseURL, authType, token, healthPath, versionPath string, enabled bool, note, operator string, operatorID uint, ip string) (*model.ServiceInstance, error) {
	inst, err := s.getInstance(id)
	if err != nil {
		return nil, err
	}
	kind, name, baseURL, authType, healthPath, versionPath, err = validate(kind, name, baseURL, authType, healthPath, versionPath)
	if err != nil {
		return nil, err
	}
	if err := s.checkBaseURLPrivate(baseURL); err != nil {
		return nil, err
	}
	if other, err := s.repo.FindByName(name); err == nil && other.ID != inst.ID {
		return nil, apperr.ErrNameTaken
	} else if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}
	inst.Kind = kind
	inst.Name = name
	inst.BaseURL = baseURL
	inst.AuthType = authType
	inst.HealthPath = healthPath
	inst.VersionPath = versionPath
	inst.Enabled = enabled
	note, err = validateNote(note)
	if err != nil {
		return nil, err
	}
	inst.Note = note
	if token != "" {
		cipher, err := s.box.Seal(token)
		if err != nil {
			return nil, err
		}
		inst.TokenCiphertext = cipher
	}
	if err := s.repo.Save(inst); err != nil {
		return nil, err
	}
	inst.FillHasToken()
	s.recordAudit(operator, operatorID, ip, "update_instance", "instance", inst.ID, inst.Name, "编辑服务实例")
	return inst, nil
}

// List 全量列表。
func (s *InstanceService) List() ([]model.ServiceInstance, error) {
	list, err := s.repo.List()
	if err != nil {
		return nil, err
	}
	model.FillHasTokenAll(list)
	return list, nil
}

// Get 单个实例。
func (s *InstanceService) Get(id uint) (*model.ServiceInstance, error) {
	inst, err := s.getInstance(id)
	if err != nil {
		return nil, err
	}
	inst.FillHasToken()
	return inst, nil
}

// getInstance 按主键取实例；不存在映射为 ErrInstanceNotFound（各方法共用）。
func (s *InstanceService) getInstance(id uint) (*model.ServiceInstance, error) {
	inst, err := s.repo.FindByID(id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, apperr.ErrInstanceNotFound
		}
		return nil, err
	}
	return inst, nil
}

// Delete 删除实例。
func (s *InstanceService) Delete(id uint, operator string, operatorID uint, ip string) error {
	// 删除幂等：不存在也视为成功（与旧行为一致）。
	if err := s.repo.Delete(id); err != nil {
		return err
	}
	// 审计尽力而为：实例已不存在时不阻断删除成功。
	if inst, err := s.repo.FindByID(id); err == nil {
		s.recordAudit(operator, operatorID, ip, "delete_instance", "instance", id, inst.Name, "删除服务实例")
	}
	return nil
}

// Probe 立即探测一次：健康路径 2xx → lastStatus=ok，否则 fail；
// 版本端点（BaseURL + /api/version）可选，取到则记录 LastVersion。
// 探测结果是数据不是异常：网络失败只写回 fail，不向上抛错。
func (s *InstanceService) Probe(id uint) (*model.ServiceInstance, error) {
	inst, err := s.getInstance(id)
	if err != nil {
		return nil, err
	}
	status, version := s.probeOne(inst)
	if err := s.repo.SaveProbeResult(inst.ID, status, version, time.Now()); err != nil {
		return nil, err
	}
	inst.LastStatus = status
	inst.LastVersion = version
	now := time.Now()
	inst.LastCheckAt = &now
	inst.FillHasToken()
	return inst, nil
}

// probeHTTP 探测用客户端（包级变量便于测试替换目标地址；超时 5s）。
// CheckRedirect：最多 3 跳，公网目标不许被重定向进私网/元数据（SSRF 防护）。
var probeHTTP = &http.Client{
	Timeout:       5 * time.Second,
	CheckRedirect: netguard.RedirectGuard(3),
}

func (s *InstanceService) probeOne(inst *model.ServiceInstance) (string, *string) {
	base := strings.TrimRight(inst.BaseURL, "/")
	if !s.getOK(base+inst.HealthPath, inst.AuthType, inst.TokenCiphertext) {
		// 日志只记实例名与 URL，不记凭据
		slog.Warn("服务探测失败", "instance", inst.Name, "url", base+inst.HealthPath)
		return "fail", nil
	}
	return "ok", s.fetchVersion(base, inst.VersionPath, inst.AuthType, inst.TokenCiphertext)
}

func (s *InstanceService) getOK(rawURL, authType, cipher string) bool {
	resp, err := s.doGet(rawURL, authType, cipher)
	if err != nil {
		return false
	}
	defer func() { _ = resp.Body.Close() }()
	return resp.StatusCode >= 200 && resp.StatusCode < 300
}

// fetchVersion 版本信息可选：端点缺失/非 2xx/解析失败一律返回 nil。
// path 为空时回落 /api/version（兼容存量行）。
func (s *InstanceService) fetchVersion(base, path, authType, cipher string) *string {
	if path == "" {
		path = DefaultVersionPath
	}
	resp, err := s.doGet(base+path, authType, cipher)
	if err != nil {
		return nil
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil
	}
	var vi struct {
		Version string `json:"version"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&vi); err != nil || vi.Version == "" {
		return nil
	}
	return &vi.Version
}

// ProbeAllResult 单实例批量探测结果（json camelCase，handler 直接透传）。
type ProbeAllResult struct {
	ID          uint    `json:"id"`
	Name        string  `json:"name"`
	LastStatus  string  `json:"lastStatus"`
	LastVersion *string `json:"lastVersion,omitempty"`
}

// ProbeConcurrency 批量探测的并发上限（有界：避免实例多时打爆目标服务与本机出口）。
const ProbeConcurrency = 8

// ProbeAll 并发探测全部实例（有界并发），结果逐个写回；
// 单个实例的探测失败只落 fail，不影响其他实例，也不向上抛错。
func (s *InstanceService) ProbeAll() ([]ProbeAllResult, error) {
	list, err := s.repo.List()
	if err != nil {
		return nil, err
	}
	results := make([]ProbeAllResult, len(list))
	sem := make(chan struct{}, ProbeConcurrency)
	var wg sync.WaitGroup
	for i := range list {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			sem <- struct{}{}
			defer func() { <-sem }()
			inst := &list[i]
			status, version := s.probeOne(inst)
			if err := s.repo.SaveProbeResult(inst.ID, status, version, time.Now()); err != nil {
				slog.Warn("批量探测写回失败", "instance", inst.Name, "err", err)
			}
			results[i] = ProbeAllResult{ID: inst.ID, Name: inst.Name, LastStatus: status, LastVersion: version}
		}(i)
	}
	wg.Wait()
	return results, nil
}

func (s *InstanceService) doGet(rawURL, authType, cipher string) (*http.Response, error) {
	req, err := http.NewRequest(http.MethodGet, rawURL, nil)
	if err != nil {
		return nil, err
	}
	if authType == AuthBearer && cipher != "" {
		plain, err := s.box.Open(cipher)
		if err != nil {
			return nil, err
		}
		req.Header.Set("Authorization", "Bearer "+plain)
	}
	return probeHTTP.Do(req)
}

// ── 更新编排（经 kind 对应 adapter 代理目标服务）──

// resolveUpdater 按实例的服务类型解析更新 adapter；
// 未注册的 kind（含 generic）一律不支持——内核不枚举项目组服务类型。
func (s *InstanceService) resolveUpdater(inst *model.ServiceInstance) (adapter.Updater, error) {
	if s.updates == nil {
		return nil, apperr.ErrKindUnknown
	}
	u, ok := s.updates.Updater(inst.Kind)
	if !ok {
		return nil, apperr.ErrKindUnknown
	}
	return u, nil
}

// credential 解密目标服务访问凭据；none 鉴权返回空串（能否访问由目标侧裁决）。
func (s *InstanceService) credential(inst *model.ServiceInstance) (string, error) {
	if inst.AuthType != AuthBearer {
		return "", nil
	}
	plain, err := s.box.Open(inst.TokenCiphertext)
	if err != nil {
		return "", fmt.Errorf("凭据解密失败: %w", err)
	}
	return plain, nil
}

// updateContext 更新编排公共前缀：取实例 → 解析更新 adapter → 解密凭据。
// 任一环节失败直接返回该错误，调用方原样上抛。
func (s *InstanceService) updateContext(id uint) (*model.ServiceInstance, adapter.Updater, string, error) {
	inst, err := s.getInstance(id)
	if err != nil {
		return nil, nil, "", err
	}
	u, err := s.resolveUpdater(inst)
	if err != nil {
		return nil, nil, "", err
	}
	token, err := s.credential(inst)
	if err != nil {
		return nil, nil, "", err
	}
	return inst, u, token, nil
}

// UpdateCheck 检查目标服务的新版本（目标本地版本 vs 其更新源最新版本）。
func (s *InstanceService) UpdateCheck(id uint) (*adapter.UpdateCheck, error) {
	inst, u, token, err := s.updateContext(id)
	if err != nil {
		return nil, err
	}
	return u.Check(inst.BaseURL, token)
}

// UpdateStatus 查询目标更新任务状态（Web 端轮询）。
func (s *InstanceService) UpdateStatus(id uint) (*adapter.UpdateStatus, error) {
	inst, u, token, err := s.updateContext(id)
	if err != nil {
		return nil, err
	}
	return u.Status(inst.BaseURL, token)
}

// UpdateStart 触发目标在线更新（异步执行；进度由 UpdateStatus 轮询）。
func (s *InstanceService) UpdateStart(id uint) error {
	inst, u, token, err := s.updateContext(id)
	if err != nil {
		return err
	}
	if err := u.Start(inst.BaseURL, token); err != nil {
		return err
	}
	// 日志只记实例名与类型，不记凭据
	slog.Info("已触发远程更新", "instance", inst.Name, "kind", inst.Kind)
	return nil
}

// ── 管理操作编排（统一管理后台：经 adminer 代理目标服务站长 API）──

// resolveAdminer 按实例的服务类型解析管理 adapter；未注册的 kind（含 generic）一律不支持。
func (s *InstanceService) resolveAdminer(inst *model.ServiceInstance) (adapter.Adminer, error) {
	if s.updates == nil {
		return nil, apperr.ErrKindUnknown
	}
	a, ok := s.updates.Adminer(inst.Kind)
	if !ok {
		return nil, apperr.ErrKindUnknown
	}
	return a, nil
}

// AdminStats 目标服务概览统计。
func (s *InstanceService) AdminStats(id uint) (*adapter.AdminStats, error) {
	inst, a, token, err := s.adminContext(id)
	if err != nil {
		return nil, err
	}
	return a.Stats(inst.BaseURL, token)
}

// AdminUsers 目标服务用户分页列表（筛选参数已由 handler 归一）。
func (s *InstanceService) AdminUsers(id uint, page, pageSize int, kw, role, status string) (*adapter.AdminUserPage, error) {
	inst, a, token, err := s.adminContext(id)
	if err != nil {
		return nil, err
	}
	return a.Users(inst.BaseURL, token, page, pageSize, kw, role, status)
}

// AdminBan 封禁目标用户（days=0 永久）。
func (s *InstanceService) AdminBan(id, targetUserID uint, days int, reason string) error {
	inst, a, token, err := s.adminContext(id)
	if err != nil {
		return err
	}
	if err := a.Ban(inst.BaseURL, token, targetUserID, days, reason); err != nil {
		return err
	}
	// 管理操作记 info 日志（只记实例名、动作与目标 id，不记凭据与原因全文）
	slog.Info("管理操作：封禁", "instance", inst.Name, "targetUser", targetUserID, "days", days)
	return nil
}

// AdminUnban 解封目标用户。
func (s *InstanceService) AdminUnban(id, targetUserID uint) error {
	inst, a, token, err := s.adminContext(id)
	if err != nil {
		return err
	}
	if err := a.Unban(inst.BaseURL, token, targetUserID); err != nil {
		return err
	}
	slog.Info("管理操作：解封", "instance", inst.Name, "targetUser", targetUserID)
	return nil
}

// AdminKick 强制下线目标用户（不封禁），返回目标端 wasOnline。
func (s *InstanceService) AdminKick(id, targetUserID uint) (bool, error) {
	inst, a, token, err := s.adminContext(id)
	if err != nil {
		return false, err
	}
	wasOnline, err := a.Kick(inst.BaseURL, token, targetUserID)
	if err != nil {
		return false, err
	}
	slog.Info("管理操作：强制下线", "instance", inst.Name, "targetUser", targetUserID, "wasOnline", wasOnline)
	return wasOnline, nil
}

// AdminResetPassword 目标端随机重置密码（返回一次性明文，Hub 不落库不记日志）。
func (s *InstanceService) AdminResetPassword(id, targetUserID uint) (string, error) {
	inst, a, token, err := s.adminContext(id)
	if err != nil {
		return "", err
	}
	pwd, err := a.ResetPassword(inst.BaseURL, token, targetUserID)
	if err != nil {
		return "", err
	}
	slog.Info("管理操作：重置密码", "instance", inst.Name, "targetUser", targetUserID)
	return pwd, nil
}

// adminContext 管理编排公共前缀：取实例 → 解析 adapter → 解密凭据。
// 任一环节失败直接返回该错误，调用方原样上抛；仅内部复用，不改对外方法签名。
func (s *InstanceService) adminContext(id uint) (*model.ServiceInstance, adapter.Adminer, string, error) {
	inst, err := s.getInstance(id)
	if err != nil {
		return nil, nil, "", err
	}
	a, err := s.resolveAdminer(inst)
	if err != nil {
		return nil, nil, "", err
	}
	token, err := s.credential(inst)
	if err != nil {
		return nil, nil, "", err
	}
	return inst, a, token, nil
}

// AdminPlugins 目标服务插件聚合列表。
func (s *InstanceService) AdminPlugins(id uint, page, pageSize int) (*adapter.AdminPluginPage, error) {
	inst, a, token, err := s.adminContext(id)
	if err != nil {
		return nil, err
	}
	return a.Plugins(inst.BaseURL, token, page, pageSize)
}

// AdminSetPluginGlobalDisabled 站长全局下架 / 恢复插件。
func (s *InstanceService) AdminSetPluginGlobalDisabled(id uint, name string, disabled bool) (int64, error) {
	inst, a, token, err := s.adminContext(id)
	if err != nil {
		return 0, err
	}
	affected, err := a.SetPluginGlobalDisabled(inst.BaseURL, token, name, disabled)
	if err != nil {
		return 0, err
	}
	slog.Info("管理操作：插件全局状态", "instance", inst.Name, "plugin", name, "disabled", disabled, "affected", affected)
	return affected, nil
}

// AdminAudits 目标服务审计日志分页。
func (s *InstanceService) AdminAudits(id uint, page, pageSize int) (*adapter.AdminAuditPage, error) {
	inst, a, token, err := s.adminContext(id)
	if err != nil {
		return nil, err
	}
	return a.Audits(inst.BaseURL, token, page, pageSize)
}

// AdminAnnounce 向目标服务发送全站公告。
func (s *InstanceService) AdminAnnounce(id uint, content string) (*adapter.AnnounceResult, error) {
	inst, a, token, err := s.adminContext(id)
	if err != nil {
		return nil, err
	}
	res, err := a.Announce(inst.BaseURL, token, content)
	if err != nil {
		return nil, err
	}
	// 公告正文不进日志（可能含运营敏感信息），只记实例与接收人数
	slog.Info("管理操作：全站公告", "instance", inst.Name, "recipients", res.Recipients)
	return res, nil
}

// AdminSettings 目标站点设置读取（敏感字段由目标端遮蔽为 hasXxx）。
func (s *InstanceService) AdminSettings(id uint) (map[string]any, error) {
	inst, a, token, err := s.adminContext(id)
	if err != nil {
		return nil, err
	}
	return a.Settings(inst.BaseURL, token)
}

// AdminSaveSettings 写入目标站点设置（patch 透传；不记日志以免泄漏密钥类字段）。
func (s *InstanceService) AdminSaveSettings(id uint, patch map[string]any) (map[string]any, error) {
	inst, a, token, err := s.adminContext(id)
	if err != nil {
		return nil, err
	}
	res, err := a.SaveSettings(inst.BaseURL, token, patch)
	if err != nil {
		return nil, err
	}
	slog.Info("管理操作：保存站点设置", "instance", inst.Name, "groups", len(patch))
	return res, nil
}

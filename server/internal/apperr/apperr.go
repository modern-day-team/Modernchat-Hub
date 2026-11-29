// Package apperr 领域错误哨兵：各层共用的「错误语言」。
// 有了它，handler/middleware 只认错误语义、不依赖 service 具体实现，
// 即可各自映射 HTTP 状态码，避免业务层与传输层横向耦合。
package apperr

import "errors"

var (
	ErrInvalidInput       = errors.New("参数不合法")
	ErrInvalidEmail       = errors.New("邮箱格式不正确")
	ErrUsernameTaken      = errors.New("用户名已存在")
	ErrEmailTaken         = errors.New("邮箱已被使用")
	ErrInvalidCredentials = errors.New("用户名或密码错误")
	ErrInvalidToken       = errors.New("未登录或登录已过期")
	ErrBanned             = errors.New("账号封禁中")
	ErrAccountLocked      = errors.New("账号已被临时锁定") // 登录失败锁定；剩余分钟经 %w 包装
	ErrSetupRequired      = errors.New("首个注册的账号需要安装令牌（SETUP_TOKEN），请向部署方索取")

	// 服务实例域
	ErrNameTaken        = errors.New("服务名称已存在")
	ErrInstanceNotFound = errors.New("服务实例不存在")
	ErrBadBaseURL       = errors.New("Base URL 不合法：须为 http/https 且含主机名")
	// ErrPrivateTarget 与格式错误分开：私网地址格式合法，是被 SSRF 防护拦下；
	// 混用会误导用户去改格式，永远想不到是内网限制。
	ErrPrivateTarget = errors.New("不允许注册内网/回环地址（SSRF 防护）；本地联调请设置 ALLOW_PRIVATE_TARGETS=true")
	ErrAuthType      = errors.New("鉴权方式仅支持 none 或 bearer")

	// adapter 对目标服务操作的语义；具体原因经 %w 包装透传
	ErrKindUnknown       = errors.New("该服务类型不支持此操作")
	ErrTargetUnreachable = errors.New("目标服务不可达")
	ErrTargetAuth        = errors.New("目标服务凭据无效或权限不足")
	ErrUpdateUnsupported = errors.New("目标服务不支持在线更新")
	ErrUpdateBusy        = errors.New("目标服务已有更新任务进行中")

	// OAuth Provider 域
	ErrOAuthClient   = errors.New("OAuth 客户端不合法")
	ErrOAuthRedirect = errors.New("回调地址未注册")
	ErrOAuthCode     = errors.New("授权码无效或已使用")
	ErrOAuthToken    = errors.New("访问令牌无效")
)

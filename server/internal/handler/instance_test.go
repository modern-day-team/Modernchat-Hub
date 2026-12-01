package handler

import (
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/gin-gonic/gin"

	"github.com/modern-day-team/Modernchat-Hub/server/internal/adapter"
)

// fakeInstanceAdmin 只供管理代理端点测试：记录入参，其余能力返回空结果。
type fakeInstanceAdmin struct {
	gotKW      string
	banCalled  bool
	gotBanDays int
}

func (f *fakeInstanceAdmin) AdminStats(uint) (*adapter.AdminStats, error) {
	return &adapter.AdminStats{}, nil
}

func (f *fakeInstanceAdmin) AdminUsers(_ uint, _, _ int, kw, _, _ string) (*adapter.AdminUserPage, error) {
	f.gotKW = kw
	return &adapter.AdminUserPage{Users: []adapter.AdminUser{}}, nil
}

func (f *fakeInstanceAdmin) AdminBan(_ uint, _ uint, days int, _ string) error {
	f.banCalled = true
	f.gotBanDays = days
	return nil
}

func (f *fakeInstanceAdmin) AdminUnban(_, _ uint) error { return nil }

func (f *fakeInstanceAdmin) AdminKick(_, _ uint) (bool, error) { return false, nil }

func (f *fakeInstanceAdmin) AdminResetPassword(_, _ uint) (string, error) { return "", nil }

func (f *fakeInstanceAdmin) AdminPlugins(uint, int, int) (*adapter.AdminPluginPage, error) {
	return &adapter.AdminPluginPage{}, nil
}

func (f *fakeInstanceAdmin) AdminSetPluginGlobalDisabled(uint, string, bool) (int64, error) {
	return 0, nil
}

func (f *fakeInstanceAdmin) AdminAudits(uint, int, int) (*adapter.AdminAuditPage, error) {
	return &adapter.AdminAuditPage{}, nil
}

func (f *fakeInstanceAdmin) AdminAnnounce(uint, string) (*adapter.AnnounceResult, error) {
	return &adapter.AnnounceResult{}, nil
}

func (f *fakeInstanceAdmin) AdminSettings(uint) (map[string]any, error) {
	return map[string]any{}, nil
}

func (f *fakeInstanceAdmin) AdminSaveSettings(uint, map[string]any) (map[string]any, error) {
	return map[string]any{}, nil
}

func newInstanceTestRouter(admins InstanceAdmin) *gin.Engine {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	h := NewInstanceHandler(nil, nil, admins)
	r.GET("/services/:id/admin/users", h.AdminUsers)
	r.POST("/services/:id/admin/users/:uid/ban", h.AdminBan)
	return r
}

// TestAdminUsersKeywordTruncatesByRune 关键词超 50 字时按「字符」截断：
// 不能把多字节字符劈开成非法 UTF-8 再透传给目标服务。
func TestAdminUsersKeywordTruncatesByRune(t *testing.T) {
	f := &fakeInstanceAdmin{}
	kw := strings.Repeat("测", 60)
	w := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/services/1/admin/users?"+url.Values{"kw": {kw}}.Encode(), nil)
	newInstanceTestRouter(f).ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("应 200，got %d body=%s", w.Code, w.Body.String())
	}
	if !utf8.ValidString(f.gotKW) {
		t.Fatalf("截断后的关键词不是合法 UTF-8: %q", f.gotKW)
	}
	if want := strings.Repeat("测", 50); f.gotKW != want {
		t.Fatalf("关键词应截断为前 50 个字符，got %d 个字符", utf8.RuneCountInString(f.gotKW))
	}
}

// TestAdminBanRejectsMalformedBody body 可省略，但格式错误不能被静默当成默认值。
func TestAdminBanRejectsMalformedBody(t *testing.T) {
	f := &fakeInstanceAdmin{}
	w := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/services/1/admin/users/2/ban", strings.NewReader(`{"days":"abc"}`))
	req.Header.Set("Content-Type", "application/json")
	newInstanceTestRouter(f).ServeHTTP(w, req)

	if w.Code != http.StatusBadRequest {
		t.Fatalf("非法 days 应 400，got %d body=%s", w.Code, w.Body.String())
	}
	if f.banCalled {
		t.Fatal("参数非法时不应调用目标服务")
	}
}

// TestAdminBanEmptyBodyUsesDefault 省略 body 仍是合法请求（默认 7 天）。
func TestAdminBanEmptyBodyUsesDefault(t *testing.T) {
	f := &fakeInstanceAdmin{}
	w := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/services/1/admin/users/2/ban", nil)
	req.Header.Set("Content-Type", "application/json")
	newInstanceTestRouter(f).ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("空 body 应 200，got %d body=%s", w.Code, w.Body.String())
	}
	if !f.banCalled || f.gotBanDays != 7 {
		t.Fatalf("空 body 应走默认 7 天，called=%v days=%d", f.banCalled, f.gotBanDays)
	}
}

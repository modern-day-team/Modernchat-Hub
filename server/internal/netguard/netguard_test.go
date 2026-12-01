package netguard

import (
	"context"
	"net"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

// 拨号 IP 校验：allowPrivate=false 时，私网字面 IP 必须被拒绝（防 DNS rebinding / 直连内网）。
func TestSafeDialerBlocksPrivateLiteralIP(t *testing.T) {
	d := &safeDialer{allowPrivate: false}
	for _, addr := range []string{"127.0.0.1:80", "10.0.0.5:80", "169.254.169.254:80", "[::1]:80"} {
		if _, err := d.DialContext(context.Background(), "tcp", addr); err == nil {
			t.Errorf("allowPrivate=false 应拒绝私网地址 %s", addr)
		}
	}
}

// allowPrivate=true（本地联调）放行私网字面 IP。
func TestSafeDialerAllowsPrivateWhenAllowed(t *testing.T) {
	d := &safeDialer{allowPrivate: true}
	// 不真实拨号，只验证不因私网校验被拒：连一个必然失败的端口，错误应是连接失败而非 SSRF 拒绝。
	_, err := d.DialContext(context.Background(), "tcp", "127.0.0.1:1")
	if err != nil && strings.Contains(err.Error(), "SSRF 防护") {
		t.Errorf("allowPrivate=true 不应触发 SSRF 拒绝：%v", err)
	}
}

// NewSafeClient 端到端：allowPrivate=false 连私网字面 IP 应失败。
func TestNewSafeClientBlocksPrivateHost(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {}))
	defer srv.Close()
	client := NewSafeClient(false, 3)
	req, _ := http.NewRequest(http.MethodGet, srv.URL, nil) // srv.URL 是 127.0.0.1
	resp, err := client.Do(req)
	if err == nil {
		t.Fatalf("allowPrivate=false 应拒绝 127.0.0.1，实际拿到响应 %v", resp)
	}
	if !strings.Contains(err.Error(), "SSRF") && !strings.Contains(err.Error(), "私网") {
		t.Logf("拨号被拒（可能经重定向/拨号层）：%v", err)
	}
}

// 公网字面 IP（示例文档地址）不应被私网校验拦截（拨号会因网络不可达失败，但不是 SSRF 拒绝）。
func TestSafeDialerPublicLiteralIPNotSSRFBlocked(t *testing.T) {
	d := &safeDialer{allowPrivate: false}
	// 8.8.8.8 是公网字面 IP：ParseIP 非空，走 net.Dialer 真实拨号（会超时/失败，但不是 SSRF 拒绝）。
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	_, err := d.DialContext(ctx, "tcp", "8.8.8.8:53")
	if err != nil && strings.Contains(err.Error(), "SSRF 防护") {
		t.Errorf("公网字面 IP 不应被 SSRF 拒绝：%v", err)
	}
}

var _ = net.IPv4len // 保留 net 引用

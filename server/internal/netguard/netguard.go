// Package netguard SSRF 防护：私网/回环/链路本地地址识别与重定向守卫。
// Hub 会以自身身份对注册的 BaseURL 发起服务端请求（探测 + adapter 代理），
// BaseURL 的 host 与每一跳重定向都要过这里的检查，防止把请求打进内网/云元数据。
package netguard

import (
	"context"
	"errors"
	"net"
	"net/http"
	"net/url"
	"strings"
	"time"
)

// ErrRedirectBlocked 重定向被拒：跳到了与初始目标不同安全等级的地址。
// 只用于 http.Client 的 CheckRedirect 返回值，不对外暴露细节。
var ErrRedirectBlocked = errors.New("重定向目标被拒绝")

// IsPrivateIP 判断 IP 是否属于私网/回环/链路本地/未指定地址（含云元数据 169.254.169.254）。
func IsPrivateIP(ip net.IP) bool {
	return ip.IsLoopback() || ip.IsPrivate() || ip.IsLinkLocalUnicast() ||
		ip.IsLinkLocalMulticast() || ip.IsUnspecified()
}

// HostIsPrivate 判断 URL 的 host 是否私网：字面 IP 直接判，域名则解析后逐个 IP 判。
// 解析失败按私网处理（fail-closed：宁可拒掉也放不进内网）。
func HostIsPrivate(rawURL string) bool {
	u, err := url.Parse(rawURL)
	if err != nil || u.Hostname() == "" {
		return true
	}
	return hostIsPrivate(u.Hostname())
}

func hostIsPrivate(host string) bool {
	if ip := net.ParseIP(host); ip != nil {
		return IsPrivateIP(ip)
	}
	if strings.EqualFold(host, "localhost") {
		return true
	}
	ips, err := net.LookupIP(host)
	if err != nil {
		return true
	}
	for _, ip := range ips {
		if IsPrivateIP(ip) {
			return true
		}
	}
	return false
}

// RedirectGuard 生成 http.Client 的 CheckRedirect：最多 maxHops 跳，
// 且每一跳的「公网/私网」属性不得比初始目标更私密（公网目标不许重定向进私网）。
// 私网目标（本地开发）之间互跳不受影响。
func RedirectGuard(maxHops int) func(*http.Request, []*http.Request) error {
	return func(req *http.Request, via []*http.Request) error {
		if len(via) >= maxHops {
			return errors.New("stopped after too many redirects") // 与 net/http 内建文案一致
		}
		if len(via) == 0 {
			return nil
		}
		// via[0] 是初始请求：私网目标随意互跳；公网目标不许被 302 带进私网/元数据
		if priv0, priv := hostIsPrivate(via[0].URL.Hostname()), hostIsPrivate(req.URL.Hostname()); !priv0 && priv {
			return ErrRedirectBlocked
		}
		return nil
	}
}

// safeDialer 共享拨号器：DialContext 在连接时解析并校验目标 IP，
// 防 DNS rebinding（注册时校验的是当时的解析结果，恶意 DNS 可在请求时改解析到私网）。
type safeDialer struct{ allowPrivate bool }

func (d *safeDialer) DialContext(ctx context.Context, network, addr string) (net.Conn, error) {
	hostname, _, err := net.SplitHostPort(addr)
	if err != nil {
		hostname = addr
	}
	if !d.allowPrivate {
		if ip := net.ParseIP(hostname); ip != nil {
			// 字面 IP：直接判私网。
			if IsPrivateIP(ip) {
				return nil, errors.New("SSRF 防护：拨号目标是私网地址，已拒绝")
			}
		} else {
			// 域名：解析后逐个 IP 校验，任一私网即拒绝（fail-closed，防 DNS rebinding）。
			ips, err := net.DefaultResolver.LookupIP(ctx, network, hostname)
			if err != nil {
				return nil, err
			}
			for _, ip := range ips {
				if IsPrivateIP(ip) {
					return nil, errors.New("SSRF 防护：拨号目标解析到私网地址，已拒绝")
				}
			}
		}
	}
	dialer := &net.Dialer{Timeout: 10 * time.Second}
	return dialer.DialContext(ctx, network, addr)
}

// NewSafeClient 构造带拨号 IP 校验与重定向守卫的 HTTP 客户端。
// allowPrivate=true（本地联调 ALLOW_PRIVATE_TARGETS）放行私网目标；
// 生产必须为 false，防 DNS rebinding 把公网目标解析进内网/云元数据。
func NewSafeClient(allowPrivate bool, timeoutSeconds int) *http.Client {
	return &http.Client{
		Timeout:       time.Duration(timeoutSeconds) * time.Second,
		Transport: &http.Transport{
			DialContext: (&safeDialer{allowPrivate: allowPrivate}).DialContext,
		},
		CheckRedirect: RedirectGuard(3),
	}
}

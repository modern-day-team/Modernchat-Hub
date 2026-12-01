package model

import "time"

// AuditLog Hub 侧管理操作审计：谁（operator）、从哪（ip）、何时、对哪个目标做了什么。
// 高危写操作（实例增删改、OAuth 客户端管理）成功后落一条；目标端审计由 adapter 另行读取。
type AuditLog struct {
	ID         uint      `gorm:"primaryKey" json:"id"`
	OperatorID uint      `json:"operatorId"`
	Operator   string    `gorm:"size:30" json:"operator"`     // 用户名快照，便于审计可读
	Action     string    `gorm:"size:40;index" json:"action"` // create_instance | update_instance | delete_instance | oauth_client_* ...
	TargetType string    `gorm:"size:20" json:"targetType"`   // instance | oauth_client
	TargetID   uint      `json:"targetId,omitempty"`
	TargetName string    `gorm:"size:30" json:"targetName,omitempty"`
	IP         string    `gorm:"size:45" json:"ip,omitempty"`
	Detail     string    `gorm:"size:255" json:"detail,omitempty"`
	CreatedAt  time.Time `json:"createdAt"`
}

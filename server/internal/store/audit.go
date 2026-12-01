package store

import (
	"gorm.io/gorm"

	"github.com/modern-day-team/Modernchat-Hub/server/internal/model"
)

// AuditStore 审计日志数据访问（append-only）。
type AuditStore struct{ db *gorm.DB }

// NewAuditStore 构造。
func NewAuditStore(db *gorm.DB) *AuditStore { return &AuditStore{db: db} }

// Create 追加一条审计记录。
func (s *AuditStore) Create(a *model.AuditLog) error { return s.db.Create(a).Error }

// List 分页查询（按时间倒序）。
func (s *AuditStore) List(page, pageSize int) ([]model.AuditLog, int64, error) {
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}
	var rows []model.AuditLog
	var total int64
	if err := s.db.Model(&model.AuditLog{}).Count(&total).Error; err != nil {
		return nil, 0, err
	}
	if err := s.db.Order("id DESC").Offset((page - 1) * pageSize).Limit(pageSize).Find(&rows).Error; err != nil {
		return nil, 0, err
	}
	return rows, total, nil
}

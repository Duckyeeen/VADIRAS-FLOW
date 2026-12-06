"""Kiểm thử xác minh 6 hạng mục khắc phục từ báo cáo kiểm thử Sao Việt Tech."""

from __future__ import annotations

import pytest

from app.modules.ai_intelligence.providers.mock_provider import MockLLMProvider
from app.modules.ai_intelligence.swarm.schemas import PlannerProposalOutput, SpecialistFinding


SAOVIET_DEPTS = [
    {"code": "MANAGEMENT", "name": "Ban Giám đốc"},
    {"code": "ENGINEERING", "name": "Phòng Kỹ thuật & Phát triển"},
    {"code": "DEVOPS", "name": "Phòng Vận hành hạ tầng"},
    {"code": "SECURITY", "name": "Bộ phận An toàn thông tin"},
    {"code": "FINANCE", "name": "Phòng Tài chính - Kế toán"},
    {"code": "SALES", "name": "Phòng Kinh doanh"},
    {"code": "HR", "name": "Phòng Nhân sự"},
    {"code": "SUPPORT", "name": "Phòng Chăm sóc khách hàng"},
]


@pytest.mark.asyncio
async def test_dynamic_department_routing_respects_org_departments() -> None:
    """AI không gợi ý phòng ban không tồn tại (PRODUCT) cho tổ chức Sao Việt."""
    provider = MockLLMProvider()
    res = await provider.generate_structured(
        role_code="operations_analyst",
        system_prompt="test",
        user_context={
            "request_id": "req-sv-0004",
            "request_type": "ONBOARDING",
            "priority": "P2_HIGH",
            "title": "Tiếp nhận khách hàng Bình Minh Logistics",
            "sanitized_description": "Tiếp nhận và cấu hình không gian làm việc cho khách hàng mới.",
            "current_department_code": "SALES",
            "available_departments": SAOVIET_DEPTS,
            "injection_flags": [],
        },
        output_model=SpecialistFinding,
    )
    assert res.parsed.recommended_department == "SALES"
    assert res.parsed.recommended_priority == "P2_HIGH"


@pytest.mark.asyncio
async def test_p1_outage_incident_gets_high_risk() -> None:
    """Sự cố P1 lỗi 500 ngừng hoạt động phải được chấm rủi ro HIGH thay vì LOW."""
    provider = MockLLMProvider()
    res = await provider.generate_structured(
        role_code="security_risk_analyst",
        system_prompt="test",
        user_context={
            "request_id": "req-sv-0001",
            "request_type": "INCIDENT",
            "priority": "P1_CRITICAL",
            "title": "ERP báo lỗi 500 khi lập phiếu xuất kho, kho ngừng hoạt động",
            "sanitized_description": "Từ 08:30 sáng nay module kho trả lỗi 500 khiến toàn kho dừng xuất hàng.",
            "available_departments": SAOVIET_DEPTS,
            "injection_flags": [],
        },
        output_model=SpecialistFinding,
    )
    assert res.parsed.risk_level == "HIGH"
    assert res.parsed.recommended_department == "ENGINEERING"


@pytest.mark.asyncio
async def test_non_technical_proposals_avoid_github_connector() -> None:
    """Yêu cầu ONBOARDING và INTERNAL_TASK sinh HUMAN_TASK nghiệp vụ, không cứng GitHub."""
    provider = MockLLMProvider()

    onboarding = await provider.generate_structured(
        role_code="workflow_planner",
        system_prompt="test",
        user_context={
            "request_id": "req-sv-0004",
            "request_type": "ONBOARDING",
            "priority": "P2_HIGH",
            "title": "Tiếp nhận khách hàng mới",
            "sanitized_description": "Bàn giao dự án và hướng dẫn khách hàng sử dụng hệ thống.",
            "current_department_code": "SALES",
            "available_departments": SAOVIET_DEPTS,
            "injection_flags": [],
        },
        output_model=PlannerProposalOutput,
    )
    onboarding_types = [n.type for n in onboarding.parsed.proposals[0].nodes]
    assert "HUMAN_TASK" in onboarding_types
    assert "NOTIFICATION" in onboarding_types
    assert "CONNECTOR_ACTION" not in onboarding_types

    internal = await provider.generate_structured(
        role_code="workflow_planner",
        system_prompt="test",
        user_context={
            "request_id": "req-sv-0005",
            "request_type": "INTERNAL_TASK",
            "priority": "P3_MEDIUM",
            "title": "Rà soát quy trình trực sự cố Quý 4",
            "sanitized_description": "Tổng hợp lịch trực liên phòng ban và biên bản rà soát Quý 4.",
            "current_department_code": "MANAGEMENT",
            "available_departments": SAOVIET_DEPTS,
            "injection_flags": [],
        },
        output_model=PlannerProposalOutput,
    )
    internal_types = [n.type for n in internal.parsed.proposals[0].nodes]
    assert "HUMAN_TASK" in internal_types
    assert "CONNECTOR_ACTION" not in internal_types

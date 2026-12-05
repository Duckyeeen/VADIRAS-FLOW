"""Xuất sơ đồ tổ chức + tài khoản + yêu cầu của 3 công ty demo ra docs/DEMO_COMPANIES.md.

Không cần database. Chạy: python -m scripts.export_demo_companies
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "data" / "seeds"))

from demo_companies_data import COMPANIES, build_people  # noqa: E402

DEMO_DEV_PASSWORD = os.environ["DEMO_DEV_PASSWORD"]
OUT = ROOT / "docs" / "DEMO_COMPANIES.md"


def main() -> None:
    lines = [
        "# 3 công ty demo của VADIRAS FLOW",
        "",
        "Dữ liệu giả lập để quay video. Mỗi công ty là một tổ chức (tenant) riêng trong backend.",
        "Mật khẩu demo lấy từ biến môi trường DEMO_DEV_PASSWORD; không ghi giá trị vào tài liệu.",
        "Nạp dữ liệu: `python -m scripts.seed_demo_companies`.",
        "",
    ]
    for company in COMPANIES:
        people = build_people(company)
        by_dept: dict[str, list[dict]] = {}
        for person in people:
            by_dept.setdefault(person["dept_code"] or "_CUSTOMER", []).append(person)

        lines += [
            f"## {company['name']}",
            "",
            f"- Mã tổ chức (slug): `{company['slug']}`",
            f"- Lĩnh vực: {company['industry']}",
            f"- Quy mô: {company['size']}",
            f"- Số phòng ban: {len(company['departments'])} | "
            f"Nhân sự: {sum(len(d) for k, d in by_dept.items() if k != '_CUSTOMER')} | "
            f"Liên hệ khách hàng: {len(by_dept.get('_CUSTOMER', []))}",
            "",
            "### Phòng ban và vị trí",
            "",
        ]
        for dept in company["departments"]:
            lines += [f"**{dept['name']}** (`{dept['code']}`): {dept['desc']}", "",
                      "| Vị trí | Cấp bậc | Vai trò hệ thống | Nhân sự | Email |",
                      "|---|---|---|---|---|"]
            for title, level, role, names in dept["positions"]:
                for name in names:
                    person = next(p for p in people if p["full_name"] == name)
                    lines.append(
                        f"| {title} | {level} | `{role}` | {name} | `{person['email']}` |"
                    )
            lines.append("")

        lines += ["### Liên hệ khách hàng (khách ngoài công ty)", "",
                  "| Khách hàng | Người liên hệ | Mã tài khoản KH | Email |", "|---|---|---|---|"]
        for person in by_dept.get("_CUSTOMER", []):
            lines.append(
                f"| {person['org_name']} | {person['full_name']} | "
                f"`{person['customer_ref']}` | `{person['email']}` |"
            )
        lines += ["", "### Yêu cầu demo", "",
                  "| # | Người gửi | Phòng xử lý | Loại | Ưu tiên | Tiêu đề |", "|---|---|---|---|---|---|"]
        customers = [p for p in people if p["kind"] == "CUSTOMER_CONTACT"]
        for idx, (who, dept, rtype, prio, _imp, title, *_rest) in enumerate(company["requests"], 1):
            sender = (
                f"{customers[int(who.split(':')[1])]['full_name']} (khách hàng)"
                if who.startswith("customer:") else who
            )
            lines.append(f"| {idx} | {sender} | `{dept}` | {rtype} | {prio} | {title} |")
        lines.append("")

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text("\n".join(lines), encoding="utf-8")
    print(f"Đã ghi {OUT}")


if __name__ == "__main__":
    main()

import csv
import io
from datetime import date
from typing import List, Optional, Tuple

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.database.session import get_db
from app.models.user import User
from app.services.financial_calculator import (
    get_category_expense_breakdown,
    get_income_source_breakdown,
    get_monthly_series,
    get_period_summary,
)
from app.utils.dates import month_bounds, resolve_date_range, shift_month

analytics_router = APIRouter(prefix="/analytics", tags=["Analytics"])
reports_router = APIRouter(prefix="/reports", tags=["Reports"])


def _months_in_range(start: date, end: date) -> List[Tuple[int, int]]:
    months = []
    y, m = start.year, start.month
    while (y, m) <= (end.year, end.month):
        months.append((y, m))
        y, m = shift_month(y, m, 1)
    return months


def _build_report_payload(db: Session, user_id: int, start: date, end: date):
    summary = get_period_summary(db, user_id, start, end)
    months = _months_in_range(start, end)
    series = get_monthly_series(db, user_id, months=months)
    expense_breakdown = get_category_expense_breakdown(db, user_id, start, end)
    income_breakdown = get_income_source_breakdown(db, user_id, start, end)

    return {
        "start_date": start.isoformat(),
        "end_date": end.isoformat(),
        "summary": {
            "total_income": float(summary["total_income"]),
            "total_expenses": float(summary["total_expenses"]),
            "actual_savings": float(summary["actual_savings"]),
            "savings_percentage": float(summary["savings_percentage"]),
            "loan_payments": float(summary["loan_payments"]),
            "transaction_count": int(summary["transaction_count"]),
        },
        "monthly_table": series,
        "expense_breakdown": expense_breakdown,
        "income_breakdown": income_breakdown,
    }


@reports_router.get("/monthly")
def get_monthly_report(
    month: Optional[int] = Query(default=None, ge=1, le=12),
    year: Optional[int] = Query(default=None, ge=2000, le=2100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    today = date.today()
    s, e = month_bounds(year or today.year, month or today.month)
    return _build_report_payload(db, current_user.id, s, e)


@reports_router.get("/yearly")
def get_yearly_report(
    year: Optional[int] = Query(default=None, ge=2000, le=2100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sel_year = year or date.today().year
    return _build_report_payload(db, current_user.id, date(sel_year, 1, 1), date(sel_year, 12, 31))


@reports_router.get("/custom")
def get_custom_report(
    preset: str = Query(default="last_6_months"),
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    s, e = resolve_date_range(preset, start_date, end_date)
    return _build_report_payload(db, current_user.id, s, e)


@analytics_router.get("/expenses")
def analytics_expenses(
    preset: str = Query(default="this_month"),
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    s, e = resolve_date_range(preset, start_date, end_date)
    return {
        "start_date": s.isoformat(),
        "end_date": e.isoformat(),
        "categories": get_category_expense_breakdown(db, current_user.id, s, e),
        "monthly": get_monthly_series(db, current_user.id, months=_months_in_range(s, e)),
    }


@analytics_router.get("/income")
def analytics_income(
    preset: str = Query(default="this_month"),
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    s, e = resolve_date_range(preset, start_date, end_date)
    return {
        "start_date": s.isoformat(),
        "end_date": e.isoformat(),
        "sources": get_income_source_breakdown(db, current_user.id, s, e),
        "monthly": get_monthly_series(db, current_user.id, months=_months_in_range(s, e)),
    }


@analytics_router.get("/savings")
def analytics_savings(
    preset: str = Query(default="last_6_months"),
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    s, e = resolve_date_range(preset, start_date, end_date)
    return {
        "start_date": s.isoformat(),
        "end_date": e.isoformat(),
        "monthly": get_monthly_series(db, current_user.id, months=_months_in_range(s, e)),
    }


@reports_router.get("/export/csv")
def export_report_csv(
    preset: str = Query(default="last_6_months"),
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    s, e = resolve_date_range(preset, start_date, end_date)
    data = _build_report_payload(db, current_user.id, s, e)

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["PAYNEST Financial Report"])
    writer.writerow(["User", current_user.full_name, "Period", f"{s} to {e}"])
    writer.writerow([])
    writer.writerow(["Month", "Total Income (INR)", "Total Expenses (INR)", "Actual Savings (INR)", "Savings %", "Loan Payments (INR)"])
    for row in data["monthly_table"]:
        writer.writerow([
            row["label"],
            f"{row['income']:.2f}",
            f"{row['expenses']:.2f}",
            f"{row['savings']:.2f}",
            f"{row['savings_percentage']:.2f}",
            f"{row['loan_payments']:.2f}",
        ])
    writer.writerow([])
    writer.writerow(["SUMMARY", f"{data['summary']['total_income']:.2f}", f"{data['summary']['total_expenses']:.2f}", f"{data['summary']['actual_savings']:.2f}", f"{data['summary']['savings_percentage']:.2f}", f"{data['summary']['loan_payments']:.2f}"])

    filename = f"paynest_report_{s}_{e}.csv"
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@reports_router.get("/export/pdf")
def export_report_pdf(
    preset: str = Query(default="last_6_months"),
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    s, e = resolve_date_range(preset, start_date, end_date)
    data = _build_report_payload(db, current_user.id, s, e)

    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, rightMargin=36, leftMargin=36, topMargin=40, bottomMargin=36)
    styles = getSampleStyleSheet()
    elements = []

    elements.append(Paragraph("PAYNEST – Personal Financial Report", styles["Title"]))
    elements.append(Paragraph(f"Account Holder: {current_user.full_name} ({current_user.email})", styles["Normal"]))
    elements.append(Paragraph(f"Period: {s.strftime('%d %b %Y')} to {e.strftime('%d %b %Y')}", styles["Normal"]))
    elements.append(Spacer(1, 16))

    summary_rows = [
        ["Metric", "Amount (INR)"],
        ["Total Income", f"INR {data['summary']['total_income']:,.2f}"],
        ["Total Expenses", f"INR {data['summary']['total_expenses']:,.2f}"],
        ["Actual Savings", f"INR {data['summary']['actual_savings']:,.2f}"],
        ["Savings Percentage", f"{data['summary']['savings_percentage']:.2f}%"],
        ["Loan Payments (EMI)", f"INR {data['summary']['loan_payments']:,.2f}"],
        ["Completed Personal Transactions", str(data["summary"]["transaction_count"])],
    ]
    st = Table(summary_rows, colWidths=[260, 220])
    st.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#2563eb")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
            ("PADDING", (0, 0), (-1, -1), 8),
        ])
    )
    elements.append(Paragraph("Financial Summary", styles["Heading2"]))
    elements.append(st)
    elements.append(Spacer(1, 18))

    elements.append(Paragraph("Monthly Breakdown", styles["Heading2"]))
    table_rows = [["Month", "Income", "Expenses", "Actual Savings", "Savings %", "EMI Payments"]]
    for r in data["monthly_table"]:
        table_rows.append([
            r["label"],
            f"{r['income']:,.2f}",
            f"{r['expenses']:,.2f}",
            f"{r['savings']:,.2f}",
            f"{r['savings_percentage']:.1f}%",
            f"{r['loan_payments']:,.2f}",
        ])
    mt = Table(table_rows, colWidths=[90, 82, 82, 86, 66, 82])
    mt.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0f172a")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 9),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
            ("ALIGN", (1, 1), (-1, -1), "RIGHT"),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
            ("PADDING", (0, 0), (-1, -1), 6),
        ])
    )
    elements.append(mt)

    doc.build(elements)
    buffer.seek(0)
    filename = f"paynest_report_{s}_{e}.pdf"
    return StreamingResponse(
        buffer,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )

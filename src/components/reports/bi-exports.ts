import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { formatIST, formatISTDate } from "@/lib/timezone";
import { PRIORITY_META, STATUS_META } from "@/lib/utils";
import type { computeBiReportData } from "@/lib/reports-engine";

export type ComputedBiDataset = ReturnType<typeof computeBiReportData>;

function getLastAutoTableY(doc: jsPDF, fallback = 80): number {
  return (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? fallback;
}

function drawPageHeader(
  doc: jsPDF,
  sectionNumber: string,
  sectionTitle: string,
  subtitle: string
) {
  // Executive Dark Header Bar + Droxcare Orange Accent Strip
  doc.setFillColor(11, 17, 32);
  doc.rect(0, 0, 297, 22, "F");
  doc.setFillColor(255, 88, 0);
  doc.rect(0, 22, 297, 1.5, "F");

  doc.setTextColor(255, 172, 128);
  doc.setFontSize(8);
  doc.text(`DROXCARE MANAGER PORTAL  |  SECTION ${sectionNumber}`, 14, 8.5);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.text(sectionTitle, 14, 15.5);

  doc.setTextColor(203, 213, 225);
  doc.setFontSize(8);
  doc.text(subtitle, 283, 15.5, { align: "right" });

  doc.setTextColor(15, 23, 42);
}

export function exportBiCsv(data: ComputedBiDataset, scopeLabel: string) {
  const headers = [
    "Scope",
    "Project Code",
    "Project Name",
    "Team",
    "Status",
    "Actual %",
    "Expected %",
    "Tasks Done",
    "Total Tasks",
    "Deadline (IST)",
    "Forecast Date",
  ];
  const esc = (v: string | number | null | undefined) =>
    `"${String(v ?? "").replaceAll('"', '""')}"`;

  const lines = [
    headers.join(","),
    ...data.projectMetrics.map((p) =>
      [
        scopeLabel,
        p.code,
        p.name,
        p.teamName ?? "Unassigned",
        p.status,
        p.actualPercent,
        p.expectedPercent,
        p.completedTasks,
        p.totalTasks,
        p.due_date ?? "—",
        p.predictedDate ?? "Insufficient data",
      ]
        .map(esc)
        .join(",")
    ),
  ].join("\n");

  const blob = new Blob([lines], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `droxcare-bi-report-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportEmployeesCsv(data: ComputedBiDataset, scopeLabel: string) {
  const headers = [
    "Scope",
    "Employee Name",
    "Email",
    "Role",
    "Department",
    "Teams",
    "Tasks Assigned",
    "Tasks Completed",
    "Tasks In Progress",
    "Tasks Pending",
    "Overdue Tasks",
    "Completion Rate %",
    "Daily Progress Logs",
    "Hours Logged",
    "Weekly Capacity (h)",
    "Assigned Open Workload (h)",
    "Workload Utilization %",
    "Meetings Participated",
  ];
  const esc = (v: string | number | null | undefined) =>
    `"${String(v ?? "").replaceAll('"', '""')}"`;

  const lines = [
    headers.join(","),
    ...data.employeeMetrics.map((e) =>
      [
        scopeLabel,
        e.full_name,
        e.email,
        e.role,
        e.departmentName ?? "General",
        e.teamNames.join("; ") || "Unassigned",
        e.tasksAssigned,
        e.tasksCompleted,
        e.tasksInProgress,
        e.tasksPending,
        e.tasksOverdue,
        e.completionRate,
        e.dailyLogsCount,
        e.loggedHours,
        e.weeklyCapacityHours,
        e.assignedWorkloadHours,
        e.workloadUtilization,
        e.meetingsParticipated,
      ]
        .map(esc)
        .join(",")
    ),
  ].join("\n");

  const blob = new Blob([lines], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `droxcare-employees-report-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportBiExcel(data: ComputedBiDataset, scopeLabel: string) {
  const wb = XLSX.utils.book_new();

  const summarySheet = XLSX.utils.json_to_sheet([
    { Metric: "Report Scope", Value: scopeLabel },
    { Metric: "Date Window", Value: data.windowLabel },
    { Metric: "Generated At (IST)", Value: formatIST(new Date()) },
    { Metric: "Total Employees Covered", Value: data.employeeMetrics.length },
    { Metric: "Total Projects", Value: data.kpis.totalProjects },
    { Metric: "Active Projects", Value: data.kpis.activeProjects },
    { Metric: "Completed Projects", Value: data.kpis.completedProjects },
    { Metric: "Projects At Risk", Value: data.kpis.atRiskProjects },
    { Metric: "Delayed Projects", Value: data.kpis.delayedProjects },
    { Metric: "Total Teams", Value: data.kpis.totalTeams },
    { Metric: "Total Tasks", Value: data.kpis.totalTasks },
    { Metric: "Completed Tasks", Value: data.kpis.completedTasks },
    { Metric: "Overall Completion Rate (%)", Value: data.kpis.overallCompletionRate },
    {
      Metric: "Avg Project Completion Time (Days)",
      Value: data.kpis.avgProjectCompletionDays ?? "Insufficient data",
    },
  ]);
  XLSX.utils.book_append_sheet(wb, summarySheet, "Executive Summary");

  const empSheet = XLSX.utils.json_to_sheet(
    data.employeeMetrics.map((e) => ({
      Employee: e.full_name,
      Email: e.email,
      Role: e.role,
      Department: e.departmentName ?? "General",
      Teams: e.teamNames.join(", ") || "Unassigned",
      "Tasks Assigned": e.tasksAssigned,
      "Tasks Completed": e.tasksCompleted,
      "In Progress": e.tasksInProgress,
      Pending: e.tasksPending,
      Overdue: e.tasksOverdue,
      "Completion %": e.completionRate,
      "Daily Progress Logs": e.dailyLogsCount,
      "Logged Hours": e.loggedHours,
      "Workload Utilization %": e.workloadUtilization,
      "Meetings Participated": e.meetingsParticipated,
    }))
  );
  XLSX.utils.book_append_sheet(wb, empSheet, "All Employees");

  const projSheet = XLSX.utils.json_to_sheet(
    data.projectMetrics.map((p) => ({
      Code: p.code,
      Project: p.name,
      Team: p.teamName ?? "Unassigned",
      Manager: p.ownerName ?? "—",
      Priority: PRIORITY_META[p.priority].label,
      Status: p.status.replaceAll("_", " "),
      "Actual %": p.actualPercent,
      "Expected %": p.expectedPercent,
      "Done / Total": `${p.completedTasks}/${p.totalTasks}`,
      "Start Date": p.start_date ?? "—",
      Deadline: p.due_date ?? "—",
      "Forecast Date": p.predictedDate ?? "Insufficient data",
      Health: p.healthLabel,
    }))
  );
  XLSX.utils.book_append_sheet(wb, projSheet, "Projects");

  const teamSheet = XLSX.utils.json_to_sheet(
    data.teamMetrics.map((t) => ({
      Team: t.name,
      Leader: t.leaderName ?? "Unassigned",
      Members: t.memberCount,
      "Total Projects": t.totalProjects,
      "Active Projects": t.activeProjects,
      "Completed Projects": t.completedProjects,
      "Tasks Assigned": t.tasksAssigned,
      "Tasks Completed": t.tasksCompleted,
      "Completion Rate (%)": t.completionRate,
      "Avg Task Time (h)": t.avgTaskCompletionHours ?? "—",
      "Workload Utilization (%)": t.workloadUtilization,
      "Contribution (%)": t.contributionPercent,
    }))
  );
  XLSX.utils.book_append_sheet(wb, teamSheet, "Teams");

  const dailySheet = XLSX.utils.json_to_sheet(
    data.filteredProgress.map((dp) => ({
      Date: dp.progress_date,
      Source: dp.source === "task" ? "Task Daily Update" : "Project Daily Update",
      Item: `${dp.projectCode} — ${dp.projectName}`,
      Author: dp.authorName,
      "Progress %": dp.progress_percent,
      "Hours Spent": dp.time_spent_hours,
      "Work Completed": dp.work_completed,
      Blockers: dp.blockers ?? "—",
      "Next Step": dp.next_day_plan ?? "—",
    }))
  );
  XLSX.utils.book_append_sheet(wb, dailySheet, "Daily Progress");

  const taskSheet = XLSX.utils.json_to_sheet(
    data.filteredTasks.map((t) => ({
      Code: t.task_code,
      Title: t.title,
      Project: t.projectName ?? "—",
      Team: t.teamName ?? "—",
      Assignee: t.assigneeName,
      Priority: PRIORITY_META[t.priority].label,
      Status: STATUS_META[t.status].label,
      "Progress %": t.progress_percent,
      "Deadline (IST)": formatISTDate(t.deadline_at),
    }))
  );
  XLSX.utils.book_append_sheet(wb, taskSheet, "Tasks");

  XLSX.writeFile(wb, `droxcare-bi-workbook-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

/**
 * Generates a guaranteed 6+ page Enterprise Management & All-Employee PDF Report.
 */
export function exportBiPdf(
  data: ComputedBiDataset,
  scopeLabel: string,
  reportTitle = "Droxcare Manager Portal — Business Intelligence & All-Employee Report"
) {
  const doc = new jsPDF({ orientation: "landscape" });
  const generatedIst = `${formatIST(new Date())} IST`;
  const totalLoggedHours = Number(
    data.filteredProgress.reduce((s, d) => s + Number(d.time_spent_hours || 0), 0).toFixed(1)
  );

  // ============================================================================
  // PAGE 1: EXECUTIVE COVER, KPI MATRIX & AUTOMATED MANAGEMENT INSIGHTS
  // ============================================================================
  doc.setFillColor(11, 17, 32);
  doc.rect(0, 0, 297, 30, "F");
  doc.setFillColor(255, 88, 0);
  doc.rect(0, 30, 297, 2, "F");

  doc.setTextColor(255, 172, 128);
  doc.setFontSize(8.5);
  doc.text("ENTERPRISE BUSINESS INTELLIGENCE  |  MULTI-PAGE MANAGEMENT REPORT", 14, 9.5);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.text(reportTitle, 14, 18);

  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Scope: ${scopeLabel}   |   Window: ${data.windowLabel}   |   Generated: ${generatedIst}`,
    14,
    25.5
  );

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.text("1.1 Executive Summary & Organization-Wide KPIs", 14, 41);

  autoTable(doc, {
    startY: 44,
    head: [["Metric", "Value", "Metric", "Value"]],
    body: [
      [
        "Employees Covered",
        String(data.employeeMetrics.length),
        "Total Teams",
        String(data.kpis.totalTeams),
      ],
      [
        "Total Projects",
        String(data.kpis.totalProjects),
        "Active / Completed Projects",
        `${data.kpis.activeProjects} / ${data.kpis.completedProjects}`,
      ],
      [
        "Projects At Risk / Delayed",
        `${data.kpis.atRiskProjects} / ${data.kpis.delayedProjects}`,
        "Overall Completion Rate",
        `${data.kpis.overallCompletionRate}%`,
      ],
      [
        "Total Tasks / Completed",
        `${data.kpis.totalTasks} / ${data.kpis.completedTasks}`,
        "Overdue Deliverables",
        String(data.kpis.overdueTasksCount),
      ],
      [
        "Everyday Progress Submissions",
        String(data.filteredProgress.length),
        "Total Logged Working Hours",
        `${totalLoggedHours} hrs`,
      ],
      [
        "Avg Project Completion Time",
        data.kpis.avgProjectCompletionDays !== null
          ? `${data.kpis.avgProjectCompletionDays} days`
          : "Insufficient data",
        "Total / Upcoming Meetings",
        `${data.kpis.totalMeetings} / ${data.kpis.upcomingMeetings}`,
      ],
    ],
    styles: { fontSize: 8.5, cellPadding: 2.6 },
    headStyles: { fillColor: [37, 99, 235] },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  const p1InsightsY = getLastAutoTableY(doc, 102) + 8;
  doc.setFontSize(11);
  doc.text("1.2 Project Status Distribution & Automated Rule-Based Insights", 14, p1InsightsY);

  autoTable(doc, {
    startY: p1InsightsY + 3,
    head: [["Severity", "Insight Title & Analysis", "Supporting Metric", "Recommended Action"]],
    body:
      data.insights.length > 0
        ? data.insights.slice(0, 8).map((ins) => [
            ins.severity.toUpperCase(),
            `${ins.title} — ${ins.explanation}`,
            ins.metric,
            ins.recommendation,
          ])
        : [
            [
              "INFO",
              "Clean baseline — No automated risk alerts or delays triggered in current filter window.",
              `${data.kpis.totalProjects} projects`,
              "Log daily task & project progress to generate live velocity forecasts.",
            ],
          ],
    styles: { fontSize: 8, cellPadding: 2.2 },
    headStyles: { fillColor: [124, 58, 237] },
  });

  // ============================================================================
  // PAGE 2: ALL EMPLOYEES PRODUCTIVITY, WORKLOAD & EVERYDAY PROGRESS SCORECARD
  // ============================================================================
  doc.addPage();
  drawPageHeader(
    doc,
    "02",
    "All Employees Performance, Workload & Delivery Report",
    `${data.employeeMetrics.length} Employees  |  ${generatedIst}`
  );

  doc.setFontSize(11);
  doc.text("2.1 Organization-Wide Employee Directory & Delivery Metrics", 14, 32);

  autoTable(doc, {
    startY: 35,
    head: [
      [
        "Employee",
        "Role & Dept",
        "Teams",
        "Done / Assigned",
        "In Prog / Pending",
        "Overdue",
        "Rate %",
        "Daily Logs",
        "Hours",
        "Workload %",
        "Meetings",
      ],
    ],
    body:
      data.employeeMetrics.length > 0
        ? data.employeeMetrics.map((e) => [
            `${e.full_name}\n${e.email}`,
            `${e.role}\n${e.departmentName ?? "General"}`,
            e.teamNames.join(", ") || "Unassigned",
            `${e.tasksCompleted} / ${e.tasksAssigned}`,
            `${e.tasksInProgress} / ${e.tasksPending}`,
            String(e.tasksOverdue),
            `${e.completionRate}%`,
            String(e.dailyLogsCount),
            `${e.loggedHours}h`,
            `${e.workloadUtilization}%`,
            String(e.meetingsParticipated),
          ])
        : [["No employees in current filter scope", "—", "—", "0 / 0", "0 / 0", "0", "0%", "0", "0h", "0%", "0"]],
    styles: { fontSize: 7.8, cellPadding: 2.2, valign: "middle" },
    headStyles: { fillColor: [255, 88, 0] },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  const p2SummaryY = getLastAutoTableY(doc, 90) + 8;
  doc.setFontSize(10);
  doc.text("2.2 Employee Capacity & Objective Measurement Summary", 14, p2SummaryY);
  autoTable(doc, {
    startY: p2SummaryY + 3,
    head: [["Metric", "Observation"]],
    body: [
      [
        "Total Employees Evaluated",
        `${data.employeeMetrics.length} active profiles in current filter scope (${scopeLabel}).`,
      ],
      [
        "High Workload Utilization (>90%)",
        `${data.employeeMetrics.filter((e) => e.workloadUtilization > 90).length} employee(s) currently exceed 90% weekly hour capacity.`,
      ],
      [
        "Measurement Basis",
        "Values reflect actual assigned deliverables, completed tasks, and logged everyday progress records without synthetic scoring.",
      ],
    ],
    styles: { fontSize: 8, cellPadding: 2.4 },
    headStyles: { fillColor: [15, 23, 42] },
  });

  // ============================================================================
  // PAGE 3: PROJECT PORTFOLIO, HEALTH & INTELLIGENT TIMELINE PREDICTIONS
  // ============================================================================
  doc.addPage();
  drawPageHeader(
    doc,
    "03",
    "Project Portfolio, Health & Intelligent Timeline Predictions",
    `${data.projectMetrics.length} Projects  |  ${data.filteredMilestones.length} Milestones`
  );

  doc.setFontSize(11);
  doc.text("3.1 Project Delivery & Completion Forecasts", 14, 32);

  autoTable(doc, {
    startY: 35,
    head: [
      [
        "Code",
        "Project",
        "Team",
        "Manager",
        "Priority",
        "Status",
        "Actual %",
        "Expected %",
        "Tasks",
        "Deadline",
        "Forecast",
        "Health",
      ],
    ],
    body:
      data.projectMetrics.length > 0
        ? data.projectMetrics.map((p) => [
            p.code,
            p.name,
            p.teamName ?? "Unassigned",
            p.ownerName ?? "—",
            PRIORITY_META[p.priority].label,
            p.status.replaceAll("_", " "),
            `${p.actualPercent}%`,
            `${p.expectedPercent}%`,
            `${p.completedTasks}/${p.totalTasks}`,
            p.due_date ?? "—",
            p.predictedDate ?? "Insufficient data",
            p.healthLabel,
          ])
        : [["—", "No projects recorded in current filter scope.", "—", "—", "—", "—", "0%", "0%", "0/0", "—", "—", "—"]],
    styles: { fontSize: 7.5, cellPadding: 2 },
    headStyles: { fillColor: [15, 23, 42] },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  const p3MilestonesY = getLastAutoTableY(doc, 90) + 8;
  doc.setFontSize(11);
  doc.text("3.2 Project Milestones & Schedule Checkpoints", 14, p3MilestonesY);

  autoTable(doc, {
    startY: p3MilestonesY + 3,
    head: [["Project", "Milestone Title", "Phase", "Due Date (IST)", "Status", "Completed At"]],
    body:
      data.filteredMilestones.length > 0
        ? data.filteredMilestones.slice(0, 25).map((m) => [
            m.projectName,
            m.title,
            m.phase,
            m.due_date,
            m.status.toUpperCase(),
            m.completed_at ? formatISTDate(m.completed_at) : "Pending",
          ])
        : [["—", "No milestones recorded in current filter scope.", "—", "—", "—", "—"]],
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [37, 99, 235] },
  });

  // ============================================================================
  // PAGE 4: TEAM PERFORMANCE, CAPACITY & WORKLOAD DISTRIBUTION
  // ============================================================================
  doc.addPage();
  drawPageHeader(
    doc,
    "04",
    "Team Performance, Capacity & Contribution Analysis",
    `${data.teamMetrics.length} Teams  |  ${generatedIst}`
  );

  doc.setFontSize(11);
  doc.text("4.1 Team Productivity Scorecard", 14, 32);

  autoTable(doc, {
    startY: 35,
    head: [
      [
        "Team",
        "Leader",
        "Members",
        "Active / Done Projects",
        "Tasks Done / Assigned",
        "Rate %",
        "Daily Logs",
        "Hours",
        "Workload %",
        "Contribution %",
      ],
    ],
    body:
      data.teamMetrics.length > 0
        ? data.teamMetrics.map((t) => [
            t.name,
            t.leaderName ?? "Unassigned",
            String(t.memberCount),
            `${t.activeProjects} / ${t.completedProjects}`,
            `${t.tasksCompleted} / ${t.tasksAssigned}`,
            `${t.completionRate}%`,
            String(t.dailyUpdatesCount),
            `${t.loggedHours}h`,
            `${t.workloadUtilization}%`,
            `${t.contributionPercent}%`,
          ])
        : [["No teams recorded in current filter scope.", "—", "0", "0 / 0", "0 / 0", "0%", "0", "0h", "0%", "0%"]],
    styles: { fontSize: 8, cellPadding: 2.3 },
    headStyles: { fillColor: [6, 182, 212] },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  const p4CapY = getLastAutoTableY(doc, 90) + 8;
  doc.setFontSize(11);
  doc.text("4.2 Team Weekly Capacity vs. Open Estimated Workload", 14, p4CapY);

  autoTable(doc, {
    startY: p4CapY + 3,
    head: [["Team", "Weekly Capacity (h)", "Open Workload (h)", "Avg Task Completion (h)", "Utilization Status"]],
    body:
      data.teamMetrics.length > 0
        ? data.teamMetrics.map((t) => [
            t.name,
            `${t.totalWeeklyCapacity}h`,
            `${t.assignedWorkloadHours}h`,
            t.avgTaskCompletionHours !== null ? `${t.avgTaskCompletionHours}h` : "Insufficient data",
            t.workloadUtilization > 90
              ? "OVER CAPACITY (>90%)"
              : t.workloadUtilization > 65
                ? "BALANCED"
                : "AVAILABLE BANDWIDTH",
          ])
        : [["—", "0h", "0h", "—", "No teams recorded"]],
    styles: { fontSize: 8, cellPadding: 2.2 },
    headStyles: { fillColor: [15, 23, 42] },
  });

  // ============================================================================
  // PAGE 5: EVERYDAY TASK & PROJECT PROGRESS LEDGER
  // ============================================================================
  doc.addPage();
  drawPageHeader(
    doc,
    "05",
    "Everyday Task & Project Progress Ledger",
    `${data.filteredProgress.length} Progress Records  |  ${totalLoggedHours}h Logged`
  );

  doc.setFontSize(11);
  doc.text("5.1 Daily Productivity Trend (IST Calendar Days)", 14, 32);

  autoTable(doc, {
    startY: 35,
    head: [["Date (IST)", "Calendar Day", "Tasks Created", "Tasks Completed", "Daily Updates", "Hours Logged", "Avg Progress %"]],
    body: data.dailyTrendSeries.map((d) => [
      d.iso,
      d.day,
      String(d.created),
      String(d.completed),
      String(d.updates),
      `${d.hours}h`,
      d.avgProgress !== null ? `${d.avgProgress}%` : "—",
    ]),
    styles: { fontSize: 7.8, cellPadding: 1.9 },
    headStyles: { fillColor: [16, 185, 129] },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  const p5LedgerY = getLastAutoTableY(doc, 110) + 8;
  doc.setFontSize(11);
  doc.text("5.2 Detailed Everyday Progress Submissions (Tasks & Projects)", 14, p5LedgerY);

  autoTable(doc, {
    startY: p5LedgerY + 3,
    head: [["Date", "Author", "Source / Item", "Progress", "Hours", "Work Completed", "Blockers & Next Plan"]],
    body:
      data.filteredProgress.length > 0
        ? data.filteredProgress.slice(0, 35).map((dp) => [
            dp.progress_date,
            dp.authorName,
            `${dp.source === "task" ? "[Task]" : "[Project]"} ${dp.projectCode}`,
            `${dp.progress_percent}%`,
            `${dp.time_spent_hours}h`,
            dp.work_completed.slice(0, 110),
            dp.blockers
              ? `BLOCKER: ${dp.blockers}`
              : dp.next_day_plan
                ? `Next: ${dp.next_day_plan.slice(0, 80)}`
                : "—",
          ])
        : [["—", "—", "No everyday task or project progress records logged yet.", "0%", "0h", "—", "—"]],
    styles: { fontSize: 7.5, cellPadding: 2 },
    headStyles: { fillColor: [15, 23, 42] },
  });

  // ============================================================================
  // PAGE 6: DELIVERABLES (TASKS) & MEETINGS OPERATIONS REPORT
  // ============================================================================
  doc.addPage();
  drawPageHeader(
    doc,
    "06",
    "Deliverables (Tasks) & Meetings Operations Report",
    `${data.filteredTasks.length} Tasks  |  ${data.filteredMeetings.length} Meetings`
  );

  doc.setFontSize(11);
  doc.text("6.1 Task Registry & Priority Breakdown", 14, 32);

  autoTable(doc, {
    startY: 35,
    head: [["Code", "Task Title", "Assignee", "Project", "Priority", "Status", "Progress", "Deadline (IST)"]],
    body:
      data.filteredTasks.length > 0
        ? data.filteredTasks.slice(0, 40).map((t) => [
            t.task_code,
            t.title,
            t.assigneeName,
            t.projectCode ?? "—",
            PRIORITY_META[t.priority].label,
            STATUS_META[t.status].label,
            `${t.progress_percent}%`,
            formatISTDate(t.deadline_at),
          ])
        : [["—", "No tasks recorded in current filter scope.", "—", "—", "—", "—", "0%", "—"]],
    styles: { fontSize: 7.6, cellPadding: 2 },
    headStyles: { fillColor: [37, 99, 235] },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  const p6MeetingsY = getLastAutoTableY(doc, 90) + 8;
  doc.setFontSize(11);
  doc.text("6.2 Meetings Schedule & Operations History", 14, p6MeetingsY);

  autoTable(doc, {
    startY: p6MeetingsY + 3,
    head: [["Title", "Platform", "Meeting ID", "Host", "Start Time (IST)", "Duration", "Status", "Participants"]],
    body:
      data.filteredMeetings.length > 0
        ? data.filteredMeetings.slice(0, 25).map((m) => [
            m.title,
            m.provider.toUpperCase(),
            m.external_meeting_id ?? "—",
            m.hostName,
            formatIST(m.start_at, "dd MMM yyyy, HH:mm"),
            `${m.durationMinutes} min`,
            m.status.toUpperCase(),
            String(m.participantCount),
          ])
        : [["No meetings scheduled in current filter scope.", "—", "—", "—", "—", "—", "—", "0"]],
    styles: { fontSize: 7.8, cellPadding: 2 },
    headStyles: { fillColor: [124, 58, 237] },
  });

  // ============================================================================
  // RUNNING PAGE FOOTERS ON EVERY PAGE (PAGE X OF N)
  // ============================================================================
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.line(14, 198, 283, 198);
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Droxcare Manager Portal  ·  ${scopeLabel}  ·  Window: ${data.windowLabel}`,
      14,
      203
    );
    doc.text(`Page ${i} of ${totalPages}`, 283, 203, { align: "right" });
  }

  doc.save(`droxcare-executive-report-${new Date().toISOString().slice(0, 10)}.pdf`);
}

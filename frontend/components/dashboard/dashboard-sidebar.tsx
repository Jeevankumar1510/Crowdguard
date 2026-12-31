"use client";

import {
  BarChart3,
  BookOpen,
  Bot,
  FileText,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  Siren,
  Video,
} from "lucide-react";

type DashboardSidebarProps = {
  loading: boolean;
  openIncidents: number;
};

export function DashboardSidebar({ loading, openIncidents }: DashboardSidebarProps) {
  return (
    <aside className="overview-sidebar">
      <a href="#overview" className="overview-brand">
        <span className="overview-brand-mark"><ShieldCheck className="h-5 w-5" /></span>
        <span><strong>CrowdGuard</strong><small>AI OPERATIONS</small></span>
      </a>
      <nav aria-label="Dashboard navigation" className="overview-nav">
        {[
          { label: "Dashboard", href: "#overview", icon: LayoutDashboard },
          { label: "Live monitoring", href: "#monitoring", icon: Video },
          { label: "Incidents", href: "#incidents", icon: Siren },
          { label: "AI agents", href: "#agents", icon: Bot },
          { label: "Analytics", href: "#analytics", icon: BarChart3 },
          { label: "Reports", href: "#workspace", icon: FileText },
          { label: "Knowledge base", href: "#workspace", icon: BookOpen },
          { label: "Settings", href: "#workspace", icon: Settings },
        ].map(({ label, href, icon: Icon }, index) => (
          <a key={label} href={href} className={`overview-nav-link${index === 0 ? " is-active" : ""}`}>
            <Icon className="h-4 w-4" />
            <span>{label}</span>
            {label === "Incidents" && openIncidents > 0 ? (
              <span className="overview-nav-count">{openIncidents}</span>
            ) : null}
          </a>
        ))}
      </nav>
      <div className="overview-sidebar-status">
        <span className={`overview-status-dot${loading ? " is-pending" : ""}`} />
        <span>
          <strong>{loading ? "Syncing systems" : "System status"}</strong>
          <small>{loading ? "Connecting to API" : "Connected to API"}</small>
        </span>
      </div>
    </aside>
  );
}

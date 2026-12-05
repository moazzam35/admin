"use client";

import { useEffect, useState } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import {
  IconRefresh,
  IconCheck,
  IconSparkles,
} from "./icons";

// Compact dark tooltip for Recharts
function CustomTooltip({ active, payload, label }) {
  if (active && payload && payload.length) {
    return (
      <div
        style={{
          backgroundColor: "var(--admin-bg-surface-elevated)",
          border: "1px solid var(--admin-border-strong)",
          borderRadius: "var(--admin-radius-md)",
          padding: "8px 10px",
          fontFamily: "var(--admin-font-sans)",
          minWidth: 140,
        }}
      >
        <div
          style={{
            fontSize: 10.5,
            color: "var(--admin-text-muted)",
            fontWeight: 600,
            marginBottom: 4,
          }}
        >
          {label}
        </div>
        {payload.map((entry, idx) => (
          <div
            key={`tt-${idx}`}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              fontSize: 12,
              marginBottom: idx === payload.length - 1 ? 0 : 4,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  backgroundColor: entry.color,
                }}
              />
              <span style={{ color: "var(--admin-text-secondary)" }}>{entry.name}:</span>
            </div>
            <span style={{ fontWeight: 700, color: "#fff", fontFamily: "var(--admin-font-mono)" }}>
              {entry.value.toLocaleString()}
            </span>
          </div>
        ))}
      </div>
    );
  }
  return null;
}

export default function AnalyticsCharts() {
  const [mounted, setMounted] = useState(false);
  const [range, setRange] = useState(14);
  const [activeTab, setActiveTab] = useState("traffic"); // "traffic" | "hourly" | "breakdown"
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [testNotice, setTestNotice] = useState("");

  useEffect(() => {
    setMounted(true);
  }, []);

  async function fetchAnalytics(selectedRange = range, isManual = false) {
    if (isManual) setRefreshing(true);
    try {
      const res = await fetch(`/api/admin/analytics?range=${selectedRange}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        if (json.analytics) setData(json.analytics);
      }
    } catch (err) {
      console.warn("Analytics fetch failed:", err);
    } finally {
      setLoading(false);
      if (isManual) setRefreshing(false);
    }
  }

  useEffect(() => {
    fetchAnalytics(range);
  }, [range]);

  // Test visit simulator to verify real-time chart tracking right away
  async function handleSimulateVisit() {
    setSimulating(true);
    try {
      const res = await fetch("/api/public/analytics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          path: "/",
          referrer: "https://github.com/moazzam35",
        }),
      });
      if (res.ok) {
        setTestNotice("Test visit recorded! Refreshing charts…");
        await fetchAnalytics(range, false);
        setTimeout(() => setTestNotice(""), 3500);
      }
    } catch (err) {
      console.error("Simulate visit failed:", err);
    } finally {
      setSimulating(false);
    }
  }

  const trafficData = data?.dailyTraffic || [];
  const hourlyData = data?.hourlyActivity || [];
  const deviceData = data?.deviceDistribution || [];
  const referrers = data?.topReferrers || [];
  const kpis = data?.kpis || {
    totalVisitors: 0,
    totalPageViews: 0,
    viewsPerVisitor: "0.0",
    activeToday: 0,
    viewsToday: 0,
    peakWindow: "Awaiting traffic",
    hasRealData: false,
    totalRecordedHits: 0,
  };

  const totalDeviceHits = deviceData.reduce((acc, d) => acc + (d.value || 0), 0);

  if (!mounted) {
    return (
      <div className="admin-stat-card" style={{ padding: 24, margin: "28px 0" }}>
        <div className="admin-skeleton" style={{ height: 340, width: "100%" }} />
      </div>
    );
  }

  return (
    <section className="admin-analytics-section" aria-label="Website Traffic and Activity Analytics">
      {/* Test Notice Alert */}
      {testNotice && (
        <div className="admin-alert-success" style={{ marginBottom: 16 }}>
          <IconCheck size={16} />
          <span>{testNotice}</span>
        </div>
      )}

      {/* Section Header */}
      <div className="admin-analytics-head">
        <div>
          <div className="admin-analytics-badge">
            <span className="admin-analytics-live-dot" aria-hidden="true" />
            <span>Live Realtime Telemetry · Zero Dummy Data</span>
          </div>
          <h2 className="admin-analytics-title">
            Website Traffic & User Activity
          </h2>
          <p className="admin-analytics-subtitle">
            Tracking real visitors checking your portfolio, live page impressions, and active hours. Started clean from today.
          </p>
        </div>

        <div className="admin-analytics-controls">
          {/* Time range buttons */}
          <div className="admin-range-toggle">
            <button
              type="button"
              onClick={() => setRange(7)}
              className={`admin-range-btn ${range === 7 ? "admin-range-btn--active" : ""}`}
            >
              7 Days
            </button>
            <button
              type="button"
              onClick={() => setRange(14)}
              className={`admin-range-btn ${range === 14 ? "admin-range-btn--active" : ""}`}
            >
              14 Days
            </button>
            <button
              type="button"
              onClick={() => setRange(30)}
              className={`admin-range-btn ${range === 30 ? "admin-range-btn--active" : ""}`}
            >
              30 Days
            </button>
          </div>

          {/* Test Real Visit Button */}
          <button
            type="button"
            onClick={handleSimulateVisit}
            disabled={simulating}
            className="admin-btn-secondary"
            style={{ padding: "6px 12px", fontSize: 12 }}
            title="Send a real test visit hit from this browser to verify chart updates"
          >
            <IconSparkles size={13} />
            <span>{simulating ? "Logging…" : "Test Web Hit"}</span>
          </button>

          {/* Refresh Button */}
          <button
            type="button"
            onClick={() => fetchAnalytics(range, true)}
            disabled={refreshing || loading}
            className="admin-btn-ghost"
            style={{ padding: "6px 12px", fontSize: 12 }}
            title="Refresh analytics metrics"
          >
            <IconRefresh size={13} className={refreshing ? "admin-spin" : ""} />
            <span>{refreshing ? "Updating…" : "Refresh"}</span>
          </button>
        </div>
      </div>

      {/* KPI Highlight Strip */}
      <div className="admin-analytics-kpi-strip">
        <div className="admin-analytics-kpi-item">
          <span className="admin-analytics-kpi-label">Total Unique Visitors</span>
          <div className="admin-analytics-kpi-val">
            {kpis.totalVisitors.toLocaleString()}
            <span className="admin-analytics-kpi-pill">
              {kpis.totalVisitors > 0 ? "Active" : "Live"}
            </span>
          </div>
          <span className="admin-analytics-kpi-sub">Across selected {range} days</span>
        </div>

        <div className="admin-analytics-kpi-item">
          <span className="admin-analytics-kpi-label">Total Page Impressions</span>
          <div className="admin-analytics-kpi-val" style={{ color: "#38bdf8" }}>
            {kpis.totalPageViews.toLocaleString()}
          </div>
          <span className="admin-analytics-kpi-sub">{kpis.viewsPerVisitor} views per visitor avg</span>
        </div>

        <div className="admin-analytics-kpi-item">
          <span className="admin-analytics-kpi-label">Active Visitors Today</span>
          <div className="admin-analytics-kpi-val" style={{ color: "var(--admin-accent)" }}>
            {kpis.activeToday.toLocaleString()}
          </div>
          <span className="admin-analytics-kpi-sub">{kpis.viewsToday} pageviews logged today</span>
        </div>

        <div className="admin-analytics-kpi-item">
          <span className="admin-analytics-kpi-label">Peak Activity Window</span>
          <div className="admin-analytics-kpi-val" style={{ color: "#a78bfa", fontSize: 16 }}>
            {kpis.peakWindow}
          </div>
          <span className="admin-analytics-kpi-sub">Computed from real visit times</span>
        </div>
      </div>

      {/* View Switcher Tabs */}
      <div className="admin-analytics-tab-row">
        <button
          type="button"
          onClick={() => setActiveTab("traffic")}
          className={`admin-analytics-tab-btn ${activeTab === "traffic" ? "admin-analytics-tab-btn--active" : ""}`}
        >
          Daily Visitors & Pageviews
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("hourly")}
          className={`admin-analytics-tab-btn ${activeTab === "hourly" ? "admin-analytics-tab-btn--active" : ""}`}
        >
          Peak Hours (24h Activity)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("breakdown")}
          className={`admin-analytics-tab-btn ${activeTab === "breakdown" ? "admin-analytics-tab-btn--active" : ""}`}
        >
          Devices & Traffic Sources
        </button>
      </div>

      {/* Main Chart Canvas Container */}
      <div className="admin-analytics-card">
        {activeTab === "traffic" && (
          <div style={{ width: "100%", height: 340 }}>
            <div className="admin-chart-legend-top">
              <div style={{ display: "flex", alignItems: "center" }}>
                <div className="admin-chart-legend-item">
                  <span style={{ backgroundColor: "#d4ff00" }} className="admin-legend-dot" />
                  <span>Unique Visitors</span>
                </div>
                <div className="admin-chart-legend-item">
                  <span style={{ backgroundColor: "#38bdf8" }} className="admin-legend-dot" />
                  <span>Page Views</span>
                </div>
              </div>
              <span style={{ fontSize: 11, color: "var(--admin-text-muted)" }}>
                {kpis.totalRecordedHits > 0
                  ? `${kpis.totalRecordedHits} real event hits logged`
                  : "Tracking starts live from today"}
              </span>
            </div>

            <ResponsiveContainer width="100%" height={300}>
              <AreaChart data={trafficData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorVisitors" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#d4ff00" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#d4ff00" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="colorPageViews" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255, 255, 255, 0.06)" />
                <XAxis
                  dataKey="label"
                  stroke="var(--admin-text-muted)"
                  fontSize={11}
                  tickLine={false}
                  axisLine={{ stroke: "rgba(255, 255, 255, 0.08)" }}
                />
                <YAxis
                  stroke="var(--admin-text-muted)"
                  fontSize={11}
                  tickLine={false}
                  axisLine={{ stroke: "rgba(255, 255, 255, 0.08)" }}
                  allowDecimals={false}
                />
                <Tooltip content={<CustomTooltip />} />
                <Area
                  type="monotone"
                  dataKey="visitors"
                  name="Visitors"
                  stroke="#d4ff00"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#colorVisitors)"
                />
                <Area
                  type="monotone"
                  dataKey="pageViews"
                  name="Page Views"
                  stroke="#38bdf8"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#colorPageViews)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}

        {activeTab === "hourly" && (
          <div style={{ width: "100%", height: 340 }}>
            <div className="admin-chart-legend-top">
              <div className="admin-chart-legend-item">
                <span style={{ backgroundColor: "#a78bfa" }} className="admin-legend-dot" />
                <span>Visitor Traffic by Time of Day</span>
              </div>
              <span style={{ fontSize: 11, color: "var(--admin-text-muted)" }}>
                Peak window: {kpis.peakWindow}
              </span>
            </div>

            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={hourlyData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255, 255, 255, 0.06)" />
                <XAxis
                  dataKey="label"
                  stroke="var(--admin-text-muted)"
                  fontSize={10}
                  tickLine={false}
                  axisLine={{ stroke: "rgba(255, 255, 255, 0.08)" }}
                  interval={2}
                />
                <YAxis
                  stroke="var(--admin-text-muted)"
                  fontSize={11}
                  tickLine={false}
                  axisLine={{ stroke: "rgba(255, 255, 255, 0.08)" }}
                  allowDecimals={false}
                />
                <Tooltip content={<CustomTooltip />} />
                <Bar
                  dataKey="visitors"
                  name="Visitors"
                  fill="#a78bfa"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {activeTab === "breakdown" && (
          <div className="admin-breakdown-grid">
            {/* Left: Device Distribution Donut */}
            <div className="admin-breakdown-col">
              <h3 className="admin-breakdown-col-title">Device Breakdown</h3>
              {totalDeviceHits > 0 ? (
                <>
                  <div style={{ width: "100%", height: 240, position: "relative" }}>
                    <ResponsiveContainer width="100%" height={240}>
                      <PieChart>
                        <Pie
                          data={deviceData}
                          cx="50%"
                          cy="50%"
                          innerRadius={65}
                          outerRadius={92}
                          paddingAngle={4}
                          dataKey="value"
                        >
                          {deviceData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} stroke="transparent" />
                          ))}
                        </Pie>
                        <Tooltip content={<CustomTooltip />} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="admin-donut-center">
                      <span style={{ fontSize: 18, fontWeight: 700, color: "#fff" }}>
                        {kpis.totalVisitors.toLocaleString()}
                      </span>
                      <span style={{ fontSize: 10.5, color: "var(--admin-text-muted)" }}>
                        Total Users
                      </span>
                    </div>
                  </div>

                  {/* Device Legend Pill List */}
                  <div className="admin-device-legend-row">
                    {deviceData.map((item) => (
                      <div key={item.name} className="admin-device-legend-item">
                        <span style={{ backgroundColor: item.color }} className="admin-legend-dot" />
                        <span>{item.name}</span>
                        <span style={{ fontWeight: 700, color: "#fff", marginLeft: "auto" }}>
                          {item.percentage}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div
                  style={{
                    padding: "48px 16px",
                    textAlign: "center",
                    border: "1px dashed var(--admin-border-subtle)",
                    borderRadius: "var(--admin-radius-md)",
                    color: "var(--admin-text-muted)",
                    fontSize: 13,
                  }}
                >
                  <div
                    style={{
                      width: 50,
                      height: 50,
                      borderRadius: "50%",
                      border: "2px dashed rgba(255, 255, 255, 0.15)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      margin: "0 auto 12px",
                      color: "var(--admin-accent)",
                    }}
                  >
                    0
                  </div>
                  <div>No device visits recorded yet today.</div>
                  <div style={{ fontSize: 11, color: "var(--admin-text-faint)", marginTop: 4 }}>
                    Desktop & Mobile hits will appear here upon first visit.
                  </div>
                </div>
              )}
            </div>

            {/* Right: Referral Channels */}
            <div className="admin-breakdown-col">
              <h3 className="admin-breakdown-col-title">Top Traffic Referrers</h3>
              <p style={{ fontSize: 12, color: "var(--admin-text-muted)", marginBottom: 16 }}>
                Real discovery channels driving users to your portfolio site:
              </p>

              {referrers.length > 0 ? (
                <div className="admin-referrer-list">
                  {referrers.map((item, idx) => (
                    <div key={item.source} className="admin-referrer-row">
                      <div className="admin-referrer-meta">
                        <span className="admin-referrer-rank">#{idx + 1}</span>
                        <span className="admin-referrer-name">{item.source}</span>
                        <span className="admin-referrer-percent">{item.percentage} ({item.visitors})</span>
                      </div>
                      <div className="admin-referrer-bar-track">
                        <div
                          className="admin-referrer-bar-fill"
                          style={{
                            width: item.percentage,
                            backgroundColor:
                              idx === 0
                                ? "#d4ff00"
                                : idx === 1
                                ? "#38bdf8"
                                : idx === 2
                                ? "#a78bfa"
                                : "rgba(255, 255, 255, 0.4)",
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div
                  style={{
                    padding: "36px 16px",
                    textAlign: "center",
                    border: "1px dashed var(--admin-border-subtle)",
                    borderRadius: "var(--admin-radius-md)",
                    color: "var(--admin-text-muted)",
                    fontSize: 13,
                  }}
                >
                  <div>No external referrers logged yet today.</div>
                  <div style={{ fontSize: 11, color: "var(--admin-text-faint)", marginTop: 4 }}>
                    Visits from GitHub, LinkedIn, Google, and Direct hits will rank here.
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

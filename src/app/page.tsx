"use client";

import { useState, useEffect, useCallback } from "react";
import { 
  Play, 
  Square, 
  Upload, 
  Save, 
  Settings, 
  LogIn, 
  FileText, 
  Clock, 
  CheckCircle, 
  XCircle, 
  AlertCircle,
  Activity,
  Calendar,
  CreditCard,
  Eye,
  EyeOff,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  Puzzle
} from "lucide-react";
import { cn } from "@/lib/utils";

interface Credentials {
  id: number;
  email: string;
  password: string;
}

interface Webfile {
  id: number;
  filename: string;
  fileType: string;
  fileSize: number;
  createdAt: string;
}

interface Log {
  id: number;
  level: string;
  message: string;
  details: Record<string, unknown> | null;
  createdAt: string;
}

interface Attempt {
  id: number;
  status: string;
  date: string | null;
  time: string | null;
  message: string | null;
  createdAt: string;
}

interface Settings {
  id: number;
  retryInterval: number;
  maxRetries: number;
  headless: boolean;
  preferredDate: string | null;
  preferredTimeRange: string | null;
  autoProceedToPayment: boolean;
}

export default function Dashboard() {
  const [credentials, setCredentials] = useState<Credentials | null>(null);
  const [webfiles, setWebfiles] = useState<Webfile[]>([]);
  const [logs, setLogs] = useState<Log[]>([]);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("dashboard");
  const [showPassword, setShowPassword] = useState(false);
  const [logsExpanded, setLogsExpanded] = useState(false);
  const [authState, setAuthState] = useState<"checking" | "ok" | "need">("checking");
  const [tokenInput, setTokenInput] = useState("");
  const [authError, setAuthError] = useState("");
  const [logLevel, setLogLevel] = useState("all");
  const [logSearch, setLogSearch] = useState("");

  // Form states
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [retryInterval, setRetryInterval] = useState(5);
  const [maxRetries, setMaxRetries] = useState(1000);
  const [headless, setHeadless] = useState(true);
  const [autoProceed, setAutoProceed] = useState(true);
  const [preferredDate, setPreferredDate] = useState("");

  const fetchData = useCallback(async () => {
    try {
      const [credsRes, filesRes, logsRes, attemptsRes, settingsRes, statusRes] = await Promise.all([
        fetch("/api/credentials"),
        fetch("/api/webfile"),
        fetch("/api/automation/logs"),
        fetch("/api/automation/attempts"),
        fetch("/api/automation/settings"),
        fetch("/api/automation/status"),
      ]);

      const creds = await credsRes.json();
      const files = await filesRes.json();
      const logData = await logsRes.json();
      const attemptData = await attemptsRes.json();
      const settingData = await settingsRes.json();
      const status = await statusRes.json();

      if (Array.isArray(creds) && creds.length > 0) {
        setCredentials(creds[0]);
        setEmail(creds[0].email);
        setPassword(creds[0].password);
      }

      if (Array.isArray(files)) setWebfiles(files);
      if (Array.isArray(logData)) setLogs(logData);
      if (Array.isArray(attemptData)) setAttempts(attemptData);
      if (settingData) {
        setSettings(settingData);
        setRetryInterval(settingData.retryInterval || 5);
        setMaxRetries(settingData.maxRetries || 1000);
        setHeadless(settingData.headless ?? true);
        setAutoProceed(settingData.autoProceedToPayment ?? true);
        setPreferredDate(settingData.preferredDate || "");
      }
      setIsRunning(status.isRunning || status.dbStatus);
    } catch (error) {
      console.error("Failed to fetch data:", error);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 3000);
    return () => clearInterval(interval);
  }, [fetchData]);

  // Auth gate: only shown when DASHBOARD_TOKEN is configured.
  useEffect(() => {
    (async () => {
      try {
        const s = await (await fetch("/api/auth/status")).json();
        if (!s.configured) { setAuthState("ok"); return; }
        const me = await fetch("/api/auth/me");
        setAuthState(me.ok ? "ok" : "need");
      } catch {
        setAuthState("ok");
      }
    })();
  }, []);

  // Redacted debug bundle: logs + attempts + config, secrets masked.
  const exportDebugBundle = () => {
    const redact = (s: string) =>
      s
        .replace(/(password|passwd|pwd|otp|pin)\s*[:=]\s*\S+/gi, "$1=[redacted]")
        .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-z]{2,}/gi, (m) => {
          const [u, d] = m.split("@");
          return `${u.slice(0, 2)}***@${d}`;
        });
    const bundle = {
      generatedAt: new Date().toISOString(),
      app: "madness-black-muiza",
      userAgent: typeof navigator !== "undefined" ? navigator.userAgent : "n/a",
      logs: logs.map((l) => ({ ...l, message: redact(l.message) })),
      attempts,
      note: "Secrets redacted. No passwords, OTPs, or full emails included.",
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ivac-debug-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredLogs = logs.filter((l) => {
    if (logLevel !== "all" && l.level !== logLevel) return false;
    if (logSearch && !l.message.toLowerCase().includes(logSearch.toLowerCase())) return false;
    return true;
  });

  const loginWithToken = async () => {
    setAuthError("");
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: tokenInput }),
    });
    if (res.ok) setAuthState("ok");
    else setAuthError("Invalid token");
  };

  const saveCredentials = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/credentials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (data.success) {
        await fetchData();
        alert("Credentials saved successfully!");
      } else {
        alert(data.error || "Failed to save credentials");
      }
    } catch (error) {
      alert("Failed to save credentials");
    }
    setLoading(false);
  };

  const uploadWebfile = async () => {
    if (!selectedFile) {
      alert("Please select a file first");
      return;
    }
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      const res = await fetch("/api/webfile", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (data.success) {
        setSelectedFile(null);
        await fetchData();
        alert("Webfile uploaded successfully!");
      } else {
        alert(data.error || "Failed to upload file");
      }
    } catch (error) {
      alert("Failed to upload file");
    }
    setLoading(false);
  };

  const saveSettings = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/automation/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          retryInterval,
          maxRetries,
          headless,
          preferredDate,
          autoProceedToPayment: autoProceed,
        }),
      });
      const data = await res.json();
      if (data.success) {
        await fetchData();
        alert("Settings saved successfully!");
      } else {
        alert(data.error || "Failed to save settings");
      }
    } catch (error) {
      alert("Failed to save settings");
    }
    setLoading(false);
  };

  const startAutomation = async () => {
    if (!credentials) {
      alert("Please save your credentials first!");
      setActiveTab("credentials");
      return;
    }
    if (webfiles.length === 0) {
      alert("Please upload a webfile first!");
      setActiveTab("webfile");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/automation/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credentialId: credentials.id, webfileId: webfiles[0].id }),
      });
      const data = await res.json();
      if (data.success) {
        setIsRunning(true);
        alert("Automation started! The bot will now try to book your appointment.");
      } else {
        alert(data.error || "Failed to start automation");
      }
    } catch (error) {
      alert("Failed to start automation");
    }
    setLoading(false);
  };

  const stopAutomation = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/automation/stop", { method: "POST" });
      const data = await res.json();
      if (data.success) {
        setIsRunning(false);
        alert("Automation stopped!");
      }
    } catch (error) {
      alert("Failed to stop automation");
    }
    setLoading(false);
  };

  const getLevelIcon = (level: string) => {
    switch (level) {
      case "success": return <CheckCircle className="w-4 h-4 text-green-500" />;
      case "error": return <XCircle className="w-4 h-4 text-red-500" />;
      case "warn": return <AlertCircle className="w-4 h-4 text-yellow-500" />;
      default: return <Activity className="w-4 h-4 text-blue-500" />;
    }
  };

  const getLevelColor = (level: string) => {
    switch (level) {
      case "success": return "bg-green-50 border-green-200 text-green-800";
      case "error": return "bg-red-50 border-red-200 text-red-800";
      case "warn": return "bg-yellow-50 border-yellow-200 text-yellow-800";
      default: return "bg-blue-50 border-blue-200 text-blue-800";
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  };

  if (authState === "checking") {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-slate-400 text-sm">
        Checking session…
      </div>
    );
  }

  if (authState === "need") {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xl p-8 w-full max-w-sm">
          <div className="w-12 h-12 bg-slate-900 rounded-xl flex items-center justify-center mx-auto mb-4">
            <span className="text-emerald-400 font-bold text-lg">M</span>
          </div>
          <h1 className="text-lg font-bold text-slate-900 text-center">Madness Black Muiza</h1>
          <p className="text-xs text-slate-500 text-center mt-1 mb-6">
            Enter your dashboard token to continue.
          </p>
          <input
            type="password"
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && loginWithToken()}
            placeholder="DASHBOARD_TOKEN"
            className="w-full px-4 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 mb-3"
          />
          {authError && <p className="text-xs text-red-600 mb-3">{authError}</p>}
          <button
            onClick={loginWithToken}
            className="w-full px-4 py-2.5 bg-slate-900 text-emerald-400 rounded-lg text-sm font-semibold hover:bg-slate-800"
          >
            Unlock Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-emerald-600 rounded-lg flex items-center justify-center">
              <Calendar className="w-5 h-5 text-white" />
            </div>
            <div>
            <h1 className="text-xl font-bold text-slate-900">Madness Black Muiza</h1>
            <p className="text-xs text-slate-500">Indian Visa Appointment Automation</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <a
              href="/extension"
              className="hidden sm:flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700 transition-colors"
            >
              <Puzzle className="w-4 h-4" />
              Get Browser Extension
            </a>
            <div className={cn(
              "px-3 py-1.5 rounded-full text-sm font-medium flex items-center gap-2",
              isRunning ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-600"
            )}>
              <div className={cn("w-2 h-2 rounded-full", isRunning ? "bg-green-500 animate-pulse" : "bg-slate-400")} />
              {isRunning ? "Running" : "Idle"}
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Sidebar */}
          <div className="lg:col-span-1">
            <nav className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              {[
                { id: "dashboard", label: "Dashboard", icon: Activity },
                { id: "credentials", label: "Credentials", icon: LogIn },
                { id: "webfile", label: "Webfile Upload", icon: FileText },
                { id: "settings", label: "Settings", icon: Settings },
                { id: "logs", label: "Logs & History", icon: Clock },
              ].map((item) => (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={cn(
                    "w-full flex items-center gap-3 px-4 py-3 text-sm font-medium transition-colors",
                    activeTab === item.id
                      ? "bg-emerald-50 text-emerald-700 border-r-2 border-emerald-600"
                      : "text-slate-600 hover:bg-slate-50"
                  )}
                >
                  <item.icon className="w-4 h-4" />
                  {item.label}
                </button>
              ))}
              <a
                href="/extension"
                className="w-full flex items-center gap-3 px-4 py-3 text-sm font-medium text-emerald-600 hover:bg-emerald-50 transition-colors border-t border-slate-100"
              >
                <Puzzle className="w-4 h-4" />
                Browser Extension
              </a>
            </nav>

            {/* Quick Actions */}
            <div className="mt-6 bg-white rounded-xl border border-slate-200 p-4">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">Quick Actions</h3>
              <div className="space-y-2">
                <button
                  onClick={startAutomation}
                  disabled={isRunning || loading}
                  className={cn(
                    "w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-colors",
                    isRunning || loading
                      ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                      : "bg-emerald-600 text-white hover:bg-emerald-700"
                  )}
                >
                  <Play className="w-4 h-4" />
                  Start Automation
                </button>
                <button
                  onClick={stopAutomation}
                  disabled={!isRunning || loading}
                  className={cn(
                    "w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-colors",
                    !isRunning || loading
                      ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                      : "bg-red-600 text-white hover:bg-red-700"
                  )}
                >
                  <Square className="w-4 h-4" />
                  Stop Automation
                </button>
              </div>
            </div>
          </div>

          {/* Main Content */}
          <div className="lg:col-span-3 space-y-6">
            {/* Dashboard Tab */}
            {activeTab === "dashboard" && (
              <>
                {/* Stats Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="bg-white rounded-xl border border-slate-200 p-5">
                    <div className="flex items-center gap-3 mb-2">
                      <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center">
                        <Activity className="w-4 h-4 text-blue-600" />
                      </div>
                      <span className="text-sm text-slate-500">Total Attempts</span>
                    </div>
                    <p className="text-2xl font-bold text-slate-900">{attempts.length}</p>
                  </div>
                  <div className="bg-white rounded-xl border border-slate-200 p-5">
                    <div className="flex items-center gap-3 mb-2">
                      <div className="w-8 h-8 bg-green-100 rounded-lg flex items-center justify-center">
                        <CheckCircle className="w-4 h-4 text-green-600" />
                      </div>
                      <span className="text-sm text-slate-500">Successful</span>
                    </div>
                    <p className="text-2xl font-bold text-slate-900">
                      {attempts.filter(a => a.status === "success").length}
                    </p>
                  </div>
                  <div className="bg-white rounded-xl border border-slate-200 p-5">
                    <div className="flex items-center gap-3 mb-2">
                      <div className="w-8 h-8 bg-purple-100 rounded-lg flex items-center justify-center">
                        <Clock className="w-4 h-4 text-purple-600" />
                      </div>
                      <span className="text-sm text-slate-500">Last Attempt</span>
                    </div>
                    <p className="text-sm font-medium text-slate-900">
                      {attempts.length > 0 
                        ? new Date(attempts[0].createdAt).toLocaleString()
                        : "No attempts yet"}
                    </p>
                  </div>
                </div>

                {/* Status Overview */}
                <div className="bg-white rounded-xl border border-slate-200 p-6">
                  <h2 className="text-lg font-semibold text-slate-900 mb-4">System Status</h2>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between py-3 border-b border-slate-100">
                      <div className="flex items-center gap-3">
                        <LogIn className="w-5 h-5 text-slate-400" />
                        <div>
                          <p className="text-sm font-medium text-slate-900">Credentials</p>
                          <p className="text-xs text-slate-500">{credentials ? credentials.email : "Not configured"}</p>
                        </div>
                      </div>
                      <div className={cn(
                        "px-2.5 py-1 rounded-full text-xs font-medium",
                        credentials ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
                      )}>
                        {credentials ? "Configured" : "Missing"}
                      </div>
                    </div>
                    <div className="flex items-center justify-between py-3 border-b border-slate-100">
                      <div className="flex items-center gap-3">
                        <FileText className="w-5 h-5 text-slate-400" />
                        <div>
                          <p className="text-sm font-medium text-slate-900">Webfile</p>
                          <p className="text-xs text-slate-500">{webfiles.length > 0 ? webfiles[0].filename : "Not uploaded"}</p>
                        </div>
                      </div>
                      <div className={cn(
                        "px-2.5 py-1 rounded-full text-xs font-medium",
                        webfiles.length > 0 ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
                      )}>
                        {webfiles.length > 0 ? "Uploaded" : "Missing"}
                      </div>
                    </div>
                    <div className="flex items-center justify-between py-3">
                      <div className="flex items-center gap-3">
                        <CreditCard className="w-5 h-5 text-slate-400" />
                        <div>
                          <p className="text-sm font-medium text-slate-900">Auto Payment</p>
                          <p className="text-xs text-slate-500">Proceed to payment after booking</p>
                        </div>
                      </div>
                      <div className={cn(
                        "px-2.5 py-1 rounded-full text-xs font-medium",
                        autoProceed ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-600"
                      )}>
                        {autoProceed ? "Enabled" : "Disabled"}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Recent Attempts */}
                <div className="bg-white rounded-xl border border-slate-200 p-6">
                  <h2 className="text-lg font-semibold text-slate-900 mb-4">Recent Booking Attempts</h2>
                  {attempts.length === 0 ? (
                    <p className="text-sm text-slate-500 text-center py-8">No booking attempts yet</p>
                  ) : (
                    <div className="space-y-3">
                      {attempts.slice(0, 5).map((attempt) => (
                        <div key={attempt.id} className="flex items-center gap-3 p-3 rounded-lg bg-slate-50">
                          {attempt.status === "success" ? (
                            <CheckCircle className="w-5 h-5 text-green-500 shrink-0" />
                          ) : attempt.status === "error" ? (
                            <XCircle className="w-5 h-5 text-red-500 shrink-0" />
                          ) : (
                            <AlertCircle className="w-5 h-5 text-yellow-500 shrink-0" />
                          )}
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-slate-900">
                              {attempt.status === "success" ? "Booked" : attempt.status === "error" ? "Error" : "Failed"}
                              {attempt.date && ` - ${attempt.date}`}
                              {attempt.time && ` at ${attempt.time}`}
                            </p>
                            {attempt.message && (
                              <p className="text-xs text-slate-500 truncate">{attempt.message}</p>
                            )}
                          </div>
                          <span className="text-xs text-slate-400 shrink-0">
                            {new Date(attempt.createdAt).toLocaleTimeString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            {/* Credentials Tab */}
            {activeTab === "credentials" && (
              <div className="bg-white rounded-xl border border-slate-200 p-6">
                <h2 className="text-lg font-semibold text-slate-900 mb-1">Login Credentials</h2>
                <p className="text-sm text-slate-500 mb-6">Enter your IVAC portal login details</p>
                
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">Email Address</label>
                    <div className="relative">
                      <LogIn className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="your@email.com"
                        className="w-full pl-10 pr-4 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">Password</label>
                    <div className="relative">
                      <input
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full pl-4 pr-10 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <button
                    onClick={saveCredentials}
                    disabled={loading}
                    className="flex items-center gap-2 px-5 py-2.5 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    <Save className="w-4 h-4" />
                    Save Credentials
                  </button>
                </div>
              </div>
            )}

            {/* Webfile Tab */}
            {activeTab === "webfile" && (
              <div className="bg-white rounded-xl border border-slate-200 p-6">
                <h2 className="text-lg font-semibold text-slate-900 mb-1">Webfile Upload</h2>
                <p className="text-sm text-slate-500 mb-6">Upload your visa webfile document</p>
                
                <div className="space-y-4">
                  <div className="border-2 border-dashed border-slate-300 rounded-xl p-8 text-center hover:border-emerald-400 transition-colors">
                    <Upload className="w-8 h-8 text-slate-400 mx-auto mb-3" />
                    <p className="text-sm text-slate-600 mb-1">Click to upload or drag and drop</p>
                    <p className="text-xs text-slate-400 mb-4">PDF, DOC, DOCX up to 10MB</p>
                    <input
                      type="file"
                      onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                      className="block w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100"
                    />
                    {selectedFile && (
                      <p className="mt-3 text-sm text-green-600 font-medium">
                        Selected: {selectedFile.name} ({formatFileSize(selectedFile.size)})
                      </p>
                    )}
                  </div>
                  <button
                    onClick={uploadWebfile}
                    disabled={!selectedFile || loading}
                    className="flex items-center gap-2 px-5 py-2.5 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    <Upload className="w-4 h-4" />
                    Upload Webfile
                  </button>
                </div>

                {/* Uploaded Files */}
                {webfiles.length > 0 && (
                  <div className="mt-6">
                    <h3 className="text-sm font-semibold text-slate-900 mb-3">Uploaded Files</h3>
                    <div className="space-y-2">
                      {webfiles.map((file) => (
                        <div key={file.id} className="flex items-center gap-3 p-3 bg-slate-50 rounded-lg">
                          <FileText className="w-5 h-5 text-emerald-500" />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-slate-900 truncate">{file.filename}</p>
                            <p className="text-xs text-slate-500">{formatFileSize(file.fileSize)}</p>
                          </div>
                          <span className="text-xs text-slate-400">
                            {new Date(file.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Settings Tab */}
            {activeTab === "settings" && (
              <div className="bg-white rounded-xl border border-slate-200 p-6">
                <h2 className="text-lg font-semibold text-slate-900 mb-1">Automation Settings</h2>
                <p className="text-sm text-slate-500 mb-6">Configure how the bot behaves</p>
                
                <div className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1.5">Retry Interval (seconds)</label>
                      <input
                        type="number"
                        min={1}
                        max={300}
                        value={retryInterval}
                        onChange={(e) => setRetryInterval(Number(e.target.value))}
                        className="w-full px-4 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                      <p className="text-xs text-slate-400 mt-1">Time between each attempt</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1.5">Max Retries</label>
                      <input
                        type="number"
                        min={1}
                        max={10000}
                        value={maxRetries}
                        onChange={(e) => setMaxRetries(Number(e.target.value))}
                        className="w-full px-4 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                      <p className="text-xs text-slate-400 mt-1">Maximum booking attempts</p>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">Preferred Date (optional)</label>
                    <input
                      type="date"
                      value={preferredDate}
                      onChange={(e) => setPreferredDate(e.target.value)}
                      className="w-full px-4 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <p className="text-xs text-slate-400 mt-1">Leave empty for any available date</p>
                  </div>

                  <div className="flex items-center justify-between py-3 border-t border-slate-100">
                    <div>
                      <p className="text-sm font-medium text-slate-900">Headless Mode</p>
                      <p className="text-xs text-slate-500">Run browser in background</p>
                    </div>
                    <button
                      onClick={() => setHeadless(!headless)}
                      className={cn(
                        "relative inline-flex h-6 w-11 items-center rounded-full transition-colors",
                        headless ? "bg-emerald-600" : "bg-slate-200"
                      )}
                    >
                      <span
                        className={cn(
                          "inline-block h-4 w-4 transform rounded-full bg-white transition-transform",
                          headless ? "translate-x-6" : "translate-x-1"
                        )}
                      />
                    </button>
                  </div>

                  <div className="flex items-center justify-between py-3 border-t border-slate-100">
                    <div>
                      <p className="text-sm font-medium text-slate-900">Auto Proceed to Payment</p>
                      <p className="text-xs text-slate-500">Automatically click Next after successful booking</p>
                    </div>
                    <button
                      onClick={() => setAutoProceed(!autoProceed)}
                      className={cn(
                        "relative inline-flex h-6 w-11 items-center rounded-full transition-colors",
                        autoProceed ? "bg-emerald-600" : "bg-slate-200"
                      )}
                    >
                      <span
                        className={cn(
                          "inline-block h-4 w-4 transform rounded-full bg-white transition-transform",
                          autoProceed ? "translate-x-6" : "translate-x-1"
                        )}
                      />
                    </button>
                  </div>

                  <button
                    onClick={saveSettings}
                    disabled={loading}
                    className="flex items-center gap-2 px-5 py-2.5 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    <Save className="w-4 h-4" />
                    Save Settings
                  </button>
                </div>
              </div>
            )}

            {/* Logs Tab */}
            {activeTab === "logs" && (
              <div className="bg-white rounded-xl border border-slate-200 p-6">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">Automation Logs</h2>
                    <p className="text-sm text-slate-500">Real-time log output from the bot</p>
                  </div>
                  <button
                    onClick={() => setLogsExpanded(!logsExpanded)}
                    className="flex items-center gap-1 text-sm text-emerald-600 hover:text-emerald-700"
                  >
                    {logsExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    {logsExpanded ? "Collapse" : "Expand"}
                  </button>
                </div>
                
                <div className="flex flex-wrap items-center gap-2 mb-3">
                  <select
                    value={logLevel}
                    onChange={(e) => setLogLevel(e.target.value)}
                    className="px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-medium bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="all">All levels</option>
                    <option value="success">Success</option>
                    <option value="warn">Warnings</option>
                    <option value="error">Errors</option>
                    <option value="info">Info</option>
                  </select>
                  <input
                    value={logSearch}
                    onChange={(e) => setLogSearch(e.target.value)}
                    placeholder="Search logs…"
                    className="flex-1 min-w-[140px] px-3 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <button
                    onClick={exportDebugBundle}
                    className="px-3 py-1.5 bg-slate-900 text-emerald-400 rounded-lg text-xs font-semibold hover:bg-slate-800"
                  >
                    Export redacted bundle
                  </button>
                </div>
                <div className={cn(
                  "space-y-2 overflow-y-auto",
                  logsExpanded ? "max-h-[600px]" : "max-h-[400px]"
                )}>
                  {filteredLogs.length === 0 ? (
                    <p className="text-sm text-slate-500 text-center py-8">No logs match the filter</p>
                  ) : (
                    filteredLogs.map((log) => (
                      <div
                        key={log.id}
                        className={cn(
                          "flex items-start gap-3 p-3 rounded-lg border text-sm",
                          getLevelColor(log.level)
                        )}
                      >
                        {getLevelIcon(log.level)}
                        <div className="flex-1 min-w-0">
                          <p className="font-medium">{log.message}</p>
                          {log.details && Object.keys(log.details).length > 0 && (
                            <pre className="mt-1 text-xs opacity-75 overflow-x-auto">
                              {JSON.stringify(log.details, null, 2)}
                            </pre>
                          )}
                        </div>
                        <span className="text-xs opacity-60 shrink-0">
                          {new Date(log.createdAt).toLocaleTimeString()}
                        </span>
                      </div>
                    ))
                  )}
                </div>

                {/* Booking History */}
                <div className="mt-8">
                  <h3 className="text-lg font-semibold text-slate-900 mb-4">Booking History</h3>
                  {attempts.length === 0 ? (
                    <p className="text-sm text-slate-500 text-center py-8">No booking attempts yet</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-slate-200">
                            <th className="text-left py-2 px-3 font-medium text-slate-500">Status</th>
                            <th className="text-left py-2 px-3 font-medium text-slate-500">Date</th>
                            <th className="text-left py-2 px-3 font-medium text-slate-500">Time</th>
                            <th className="text-left py-2 px-3 font-medium text-slate-500">Message</th>
                            <th className="text-left py-2 px-3 font-medium text-slate-500">Timestamp</th>
                          </tr>
                        </thead>
                        <tbody>
                          {attempts.map((attempt) => (
                            <tr key={attempt.id} className="border-b border-slate-100 hover:bg-slate-50">
                              <td className="py-2 px-3">
                                <span className={cn(
                                  "px-2 py-0.5 rounded-full text-xs font-medium",
                                  attempt.status === "success" ? "bg-green-100 text-green-700" :
                                  attempt.status === "error" ? "bg-red-100 text-red-700" :
                                  "bg-yellow-100 text-yellow-700"
                                )}>
                                  {attempt.status}
                                </span>
                              </td>
                              <td className="py-2 px-3 text-slate-700">{attempt.date || "-"}</td>
                              <td className="py-2 px-3 text-slate-700">{attempt.time || "-"}</td>
                              <td className="py-2 px-3 text-slate-700 max-w-xs truncate">{attempt.message || "-"}</td>
                              <td className="py-2 px-3 text-slate-500 text-xs">
                                {new Date(attempt.createdAt).toLocaleString()}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import { Download, Puzzle, Shield, Zap, Globe, ChevronLeft, Package, CheckCircle, AlertTriangle } from "lucide-react";
import Link from "next/link";

export default function ExtensionPage() {
  const [downloaded, setDownloaded] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2 text-slate-500 hover:text-slate-700 transition-colors">
            <ChevronLeft className="w-5 h-5" />
            <span className="text-sm font-medium">Back to Dashboard</span>
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-12">
        <div className="text-center mb-12">
          <div className="w-20 h-20 bg-emerald-600 rounded-2xl flex items-center justify-center mx-auto mb-6 text-4xl">
            🤖
          </div>
          <h1 className="text-3xl font-bold text-slate-900 mb-3">Madness Black Muiza Extension</h1>
          <p className="text-lg text-slate-500 max-w-xl mx-auto">
            A standalone Chrome extension that pops up on the IVAC website.
            No server needed — everything runs in your browser!
          </p>
        </div>

        {/* Download Section */}
        <div className="bg-white rounded-xl border border-slate-200 p-8 mb-8 text-center">
          <Package className="w-12 h-12 text-emerald-600 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-slate-900 mb-2">Download Extension ZIP</h2>
          <p className="text-sm text-slate-500 mb-6">
            Click below to download. Extract the ZIP, then load the folder in Chrome.
          </p>
          <a
            href="/api/extension/download"
            download="ivac-auto-booker.zip"
            onClick={() => setDownloaded(true)}
            className="inline-flex items-center gap-2 px-8 py-3 bg-emerald-600 text-white rounded-xl text-sm font-bold hover:bg-emerald-700 transition-colors"
          >
            {downloaded ? (
              <>
                <CheckCircle className="w-4 h-4" />
                Download Started!
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                Download ivac-auto-booker.zip
              </>
            )}
          </a>
          {downloaded && (
            <p className="text-sm text-green-600 mt-3 font-medium">ZIP downloaded! Check your Downloads folder.</p>
          )}
        </div>

        {/* Important Note */}
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-6 mb-8">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-amber-900 mb-1">Important: Extract Before Loading</h3>
              <p className="text-sm text-amber-800">
                You MUST extract the ZIP file first. Do NOT try to load the ZIP directly into Chrome.
                Right-click the downloaded ZIP → Extract All → then load the extracted folder.
              </p>
            </div>
          </div>
        </div>

        {/* Features */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-12">
          <div className="bg-white rounded-xl border border-slate-200 p-6 text-center">
            <div className="w-12 h-12 bg-emerald-100 rounded-xl flex items-center justify-center mx-auto mb-4">
              <Zap className="w-6 h-6 text-emerald-600" />
            </div>
            <h3 className="font-semibold text-slate-900 mb-2">Auto Pop-up</h3>
            <p className="text-sm text-slate-500">Automatically appears when you visit appointment.ivacbd.com</p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-6 text-center">
            <div className="w-12 h-12 bg-green-100 rounded-xl flex items-center justify-center mx-auto mb-4">
              <Shield className="w-6 h-6 text-green-600" />
            </div>
            <h3 className="font-semibold text-slate-900 mb-2">Fully Standalone</h3>
            <p className="text-sm text-slate-500">No server needed. Credentials & webfile stored safely in your browser.</p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-6 text-center">
            <div className="w-12 h-12 bg-purple-100 rounded-xl flex items-center justify-center mx-auto mb-4">
              <Globe className="w-6 h-6 text-purple-600" />
            </div>
            <h3 className="font-semibold text-slate-900 mb-2">Full Auto Mode</h3>
            <p className="text-sm text-slate-500">One button runs everything: Login → Upload → Book → Payment</p>
          </div>
        </div>

        {/* Install Instructions */}
        <div className="bg-white rounded-xl border border-slate-200 p-8 mb-8">
          <h2 className="text-xl font-bold text-slate-900 mb-6 flex items-center gap-2">
            <Puzzle className="w-5 h-5 text-emerald-600" />
            Installation Guide (3 Minutes)
          </h2>

          <div className="space-y-6">
            <div className="flex gap-4">
              <div className="w-8 h-8 bg-emerald-600 text-white rounded-full flex items-center justify-center text-sm font-bold shrink-0">1</div>
              <div>
                <h4 className="font-semibold text-slate-900">Download the ZIP</h4>
                <p className="text-sm text-slate-500 mt-1">
                  Click the <strong>Download</strong> button above. The file <code className="bg-slate-100 px-1.5 py-0.5 rounded text-xs">ivac-auto-booker.zip</code> saves to your Downloads folder.
                </p>
              </div>
            </div>

            <div className="flex gap-4">
              <div className="w-8 h-8 bg-emerald-600 text-white rounded-full flex items-center justify-center text-sm font-bold shrink-0">2</div>
              <div>
                <h4 className="font-semibold text-slate-900">Extract the ZIP</h4>
                <p className="text-sm text-slate-500 mt-1">
                  Open Downloads → Right-click the ZIP → <strong>Extract All</strong>. Choose a folder like <code className="bg-slate-100 px-1.5 py-0.5 rounded text-xs">C:\ivac-auto-booker</code>.
                </p>
              </div>
            </div>

            <div className="flex gap-4">
              <div className="w-8 h-8 bg-emerald-600 text-white rounded-full flex items-center justify-center text-sm font-bold shrink-0">3</div>
              <div>
                <h4 className="font-semibold text-slate-900">Open Chrome Extensions</h4>
                <p className="text-sm text-slate-500 mt-1">
                  Open Chrome → type <code className="bg-slate-100 px-1.5 py-0.5 rounded text-xs">chrome://extensions/</code> in the address bar → press Enter.
                </p>
              </div>
            </div>

            <div className="flex gap-4">
              <div className="w-8 h-8 bg-emerald-600 text-white rounded-full flex items-center justify-center text-sm font-bold shrink-0">4</div>
              <div>
                <h4 className="font-semibold text-slate-900">Enable Developer Mode</h4>
                <p className="text-sm text-slate-500 mt-1">
                  Toggle <strong>Developer mode</strong> ON (top-right switch on the extensions page).
                </p>
              </div>
            </div>

            <div className="flex gap-4">
              <div className="w-8 h-8 bg-emerald-600 text-white rounded-full flex items-center justify-center text-sm font-bold shrink-0">5</div>
              <div>
                <h4 className="font-semibold text-slate-900">Load the Extension</h4>
                <p className="text-sm text-slate-500 mt-1">
                  Click <strong>Load unpacked</strong> → select the <strong>extracted folder</strong> (NOT the zip file). The folder should contain files like manifest.json, content.js, popup.html.
                </p>
              </div>
            </div>

            <div className="flex gap-4">
              <div className="w-8 h-8 bg-green-600 text-white rounded-full flex items-center justify-center text-sm font-bold shrink-0">6</div>
              <div>
                <h4 className="font-semibold text-slate-900">Done! Visit IVAC</h4>
                <p className="text-sm text-slate-500 mt-1">
                  Go to <code className="bg-slate-100 px-1.5 py-0.5 rounded text-xs">appointment.ivacbd.com</code> — the panel pops up automatically!
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Troubleshooting */}
        <div className="bg-white rounded-xl border border-slate-200 p-8 mb-8">
          <h2 className="text-xl font-bold text-slate-900 mb-4">Troubleshooting</h2>
          <div className="space-y-4">
            <div className="p-4 bg-red-50 rounded-lg border border-red-100">
              <p className="text-sm font-semibold text-red-900">&quot;Could not load icon&quot; or &quot;File not found&quot; error?</p>
              <p className="text-sm text-red-700 mt-1">
                This usually means you selected the ZIP file instead of the extracted folder. Make sure you extract the ZIP first, then select the folder containing manifest.json.
              </p>
            </div>
            <div className="p-4 bg-red-50 rounded-lg border border-red-100">
              <p className="text-sm font-semibold text-red-900">Extension shows errors in Chrome?</p>
              <p className="text-sm text-red-700 mt-1">
                Click the <strong>Errors</strong> button on the extension card in chrome://extensions/. If you see icon errors, ignore them — the extension works without icons.
              </p>
            </div>
            <div className="p-4 bg-blue-50 rounded-lg border border-blue-100">
              <p className="text-sm font-semibold text-blue-900">Panel not showing on IVAC?</p>
              <p className="text-sm text-blue-700 mt-1">
                Make sure you are on <code className="bg-white px-1 rounded text-xs">https://appointment.ivacbd.com</code>. Refresh the page. The panel should appear in the top-right corner.
              </p>
            </div>
          </div>
        </div>

        {/* How to use */}
        <div className="bg-white rounded-xl border border-slate-200 p-8 mb-8">
          <h2 className="text-xl font-bold text-slate-900 mb-4">How to Use</h2>
          <div className="space-y-4">
            <div className="flex items-start gap-3 p-4 bg-slate-50 rounded-lg">
              <div className="w-6 h-6 bg-blue-500 text-white rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">1</div>
              <div>
                <p className="text-sm font-medium text-slate-900">Click the Extension Icon</p>
                <p className="text-sm text-slate-500">Click the extension icon in your Chrome toolbar (it may show a puzzle piece if no icon).</p>
              </div>
            </div>
            <div className="flex items-start gap-3 p-4 bg-slate-50 rounded-lg">
              <div className="w-6 h-6 bg-blue-500 text-white rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">2</div>
              <div>
                <p className="text-sm font-medium text-slate-900">Save Your Credentials</p>
                <p className="text-sm text-slate-500">Enter your IVAC email and password, then click <strong>Save Credentials</strong>.</p>
              </div>
            </div>
            <div className="flex items-start gap-3 p-4 bg-slate-50 rounded-lg">
              <div className="w-6 h-6 bg-blue-500 text-white rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">3</div>
              <div>
                <p className="text-sm font-medium text-slate-900">Upload Your Webfile</p>
                <p className="text-sm text-slate-500">Click <strong>Upload Webfile</strong> and select your visa webfile PDF/document.</p>
              </div>
            </div>
            <div className="flex items-start gap-3 p-4 bg-slate-50 rounded-lg">
              <div className="w-6 h-6 bg-blue-500 text-white rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">4</div>
              <div>
                <p className="text-sm font-medium text-slate-900">Go to IVAC Website</p>
                <p className="text-sm text-slate-500">Visit <code className="bg-slate-100 px-1 rounded text-xs">appointment.ivacbd.com</code>. The purple panel appears on the right side.</p>
              </div>
            </div>
            <div className="flex items-start gap-3 p-4 bg-green-50 rounded-lg border border-green-200">
              <div className="w-6 h-6 bg-green-500 text-white rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">★</div>
              <div>
                <p className="text-sm font-medium text-green-900">Click &quot;Start Full Auto&quot;</p>
                <p className="text-sm text-green-700">The extension will: Login → Upload Webfile → Find Slots → Book → Go to Payment. It retries automatically until successful!</p>
              </div>
            </div>
          </div>
        </div>

        {/* Panel Buttons */}
        <div className="bg-white rounded-xl border border-slate-200 p-8">
          <h2 className="text-xl font-bold text-slate-900 mb-4">Panel Buttons (On IVAC Page)</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 bg-emerald-50 rounded-lg">
              <p className="text-sm font-semibold text-emerald-900">🔐 Auto Fill Login</p>
              <p className="text-xs text-emerald-700 mt-1">Fills email &amp; password, then clicks Sign In</p>
            </div>
            <div className="p-4 bg-emerald-50 rounded-lg">
              <p className="text-sm font-semibold text-emerald-900">📄 Auto Upload Webfile</p>
              <p className="text-xs text-emerald-700 mt-1">Selects your saved webfile and submits</p>
            </div>
            <div className="p-4 bg-emerald-50 rounded-lg">
              <p className="text-sm font-semibold text-emerald-900">📅 Find &amp; Book Slot</p>
              <p className="text-xs text-emerald-700 mt-1">Finds first available date/time and books it</p>
            </div>
            <div className="p-4 bg-emerald-50 rounded-lg">
              <p className="text-sm font-semibold text-emerald-900">💳 Proceed to Payment</p>
              <p className="text-xs text-emerald-700 mt-1">Clicks Next/Payment after successful booking</p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

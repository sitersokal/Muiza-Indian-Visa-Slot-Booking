import { chromium, Browser, Page, BrowserContext } from "playwright";
import { db } from "@/db";
import { automationLogs, bookingAttempts, automationSettings } from "@/db/schema";
import { eq } from "drizzle-orm";
import * as fs from "fs";
import * as path from "path";

const SCREENSHOTS_DIR = path.join(process.cwd(), "data", "screenshots");

if (!fs.existsSync(SCREENSHOTS_DIR)) {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
}

interface Credentials {
  email: string;
  password: string;
}

interface Webfile {
  filePath: string;
}

let activeBrowser: Browser | null = null;
let activeContext: BrowserContext | null = null;
let activePage: Page | null = null;
let isRunning = false;
let shouldStop = false;

async function log(level: "info" | "warn" | "error" | "success", message: string, details?: Record<string, unknown>) {
  console.log(`[${level.toUpperCase()}] ${message}`);
  try {
    await db.insert(automationLogs).values({
      level,
      message,
      details: details || null,
    });
  } catch (e) {
    console.error("Failed to save log:", e);
  }
}

async function takeScreenshot(name: string): Promise<string> {
  if (!activePage) return "";
  const filename = `${Date.now()}_${name}.png`;
  const filepath = path.join(SCREENSHOTS_DIR, filename);
  await activePage.screenshot({ path: filepath, fullPage: false });
  return `/screenshots/${filename}`;
}

export async function startAutomation(credentials: Credentials, webfile: Webfile) {
  if (isRunning) {
    throw new Error("Automation is already running");
  }

  isRunning = true;
  shouldStop = false;

  await db.update(automationSettings)
    .set({ isRunning: true })
    .where(eq(automationSettings.id, 1));

  await log("info", "Starting automation...");

  try {
    const settings = await db.select().from(automationSettings).where(eq(automationSettings.id, 1)).then(r => r[0]);
    const headless = settings?.headless ?? true;

    activeBrowser = await chromium.launch({
      headless,
      args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
    });

    activeContext = await activeBrowser.newContext({
      viewport: { width: 1366, height: 768 },
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    });

    activePage = await activeContext.newPage();

    await log("info", "Browser launched, navigating to login page...");
    await activePage.goto("https://appointment.ivacbd.com/signin", { waitUntil: "networkidle", timeout: 60000 });
    await takeScreenshot("login_page");

    // Login
    await log("info", "Attempting login...");
    if (!activePage) throw new Error("Page not initialized");

    await activePage.fill('input[type="email"], input[name="email"], #email', credentials.email, { timeout: 10000 }).catch(async () => {
      if (activePage) await activePage.fill('input[placeholder*="mail" i], input[placeholder*="email" i]', credentials.email, { timeout: 5000 });
    });

    await activePage.fill('input[type="password"], input[name="password"], #password', credentials.password, { timeout: 10000 }).catch(async () => {
      if (activePage) await activePage.fill('input[placeholder*="password" i], input[placeholder*="pass" i]', credentials.password, { timeout: 5000 });
    });

    await takeScreenshot("before_login_submit");

    await Promise.race([
      activePage.click('button[type="submit"], button:has-text("Sign In"), button:has-text("Login"), button:has-text("Log In")'),
      activePage.click('input[type="submit"]'),
    ]);

    await activePage.waitForLoadState("networkidle", { timeout: 30000 });
    await takeScreenshot("after_login");
    await log("success", "Login submitted, waiting for dashboard...");

    // Wait for navigation or dashboard
    await activePage.waitForTimeout(5000);

    // Check if we're still on login page (login failed)
    const currentUrl = activePage.url();
    if (currentUrl.includes("signin") || currentUrl.includes("login")) {
      await log("error", "Login failed - still on login page", { url: currentUrl });
      throw new Error("Login failed - credentials may be incorrect");
    }

    await log("success", "Login successful!");

    // Navigate to webfile upload page if not already there
    if (!currentUrl.includes("webfile") && !currentUrl.includes("upload")) {
      await log("info", "Navigating to webfile upload...");
      try {
        await Promise.race([
          activePage.click('a:has-text("Webfile"), a:has-text("Upload"), a:has-text("Appointment"), button:has-text("Webfile")'),
          activePage.goto("https://appointment.ivacbd.com/webfile", { waitUntil: "networkidle", timeout: 30000 }),
        ]);
      } catch {
        await log("warn", "Could not find webfile link, trying direct navigation...");
        await activePage.goto("https://appointment.ivacbd.com/", { waitUntil: "networkidle", timeout: 30000 });
      }
    }

    await activePage.waitForTimeout(3000);
    await takeScreenshot("webfile_page");

    // Upload webfile
    await log("info", "Uploading webfile...");
    const fileInput = await activePage.$('input[type="file"]');
    if (fileInput) {
      await fileInput.setInputFiles(webfile.filePath);
      await activePage.waitForTimeout(2000);

      // Click upload/submit button
      await Promise.race([
        activePage.click('button:has-text("Upload"), button:has-text("Submit"), button:has-text("Next")'),
        activePage.click('input[type="submit"]'),
      ]);

      await activePage.waitForTimeout(3000);
      await takeScreenshot("after_upload");
      await log("success", "Webfile uploaded successfully!");
    } else {
      await log("warn", "No file input found on page");
    }

    // Navigate to appointment booking
    await log("info", "Navigating to appointment booking...");
    try {
      await Promise.race([
        activePage.click('a:has-text("Book"), a:has-text("Appointment"), a:has-text("Schedule"), button:has-text("Book Appointment")'),
        activePage.goto("https://appointment.ivacbd.com/appointment", { waitUntil: "networkidle", timeout: 30000 }),
      ]);
    } catch {
      await log("warn", "Could not navigate to appointment page, trying homepage...");
      await activePage.goto("https://appointment.ivacbd.com/", { waitUntil: "networkidle", timeout: 30000 });
    }

    await activePage.waitForTimeout(3000);
    await takeScreenshot("appointment_page");

    // Search for available slots
    const maxRetries = settings?.maxRetries ?? 1000;
    const retryInterval = (settings?.retryInterval ?? 5) * 1000;
    let attemptCount = 0;
    let booked = false;

    while (!shouldStop && !booked && attemptCount < maxRetries) {
      attemptCount++;
      await log("info", `Attempt ${attemptCount}/${maxRetries} - Searching for available slots...`);

      try {
        // Look for date/time selectors
        const dateSelectors = await activePage.$$('select[name*="date"], input[type="date"], .date-picker, [class*="date"]');
        const timeSelectors = await activePage.$$('select[name*="time"], input[type="time"], .time-picker, [class*="time"]');

        if (dateSelectors.length > 0) {
          // Get available dates
          const availableDates = await activePage.evaluate(() => {
            const options = document.querySelectorAll('option:not([disabled])');
            return Array.from(options)
              .map(o => (o as HTMLOptionElement).value)
              .filter(v => v && v.includes("-"));
          });

          if (availableDates.length > 0) {
            await log("success", `Found ${availableDates.length} available dates!`, { dates: availableDates });

            // Select first available date
            const selectedDate = availableDates[0];
            await activePage.selectOption('select', selectedDate);
            await activePage.waitForTimeout(2000);

            // Check for available times
            const availableTimes = await activePage.evaluate(() => {
              const options = document.querySelectorAll('option:not([disabled])');
              return Array.from(options)
                .map(o => (o as HTMLOptionElement).value)
                .filter(v => v && v.includes(":"));
            });

            if (availableTimes.length > 0) {
              await log("success", `Found ${availableTimes.length} available times!`, { times: availableTimes });

              // Select first available time
              const selectedTime = availableTimes[0];
              await activePage.selectOption('select', selectedTime);
              await activePage.waitForTimeout(1000);

              // Book the slot
              await Promise.race([
                activePage.click('button:has-text("Book"), button:has-text("Confirm"), button:has-text("Submit"), input[type="submit"]'),
              ]);

              await activePage.waitForTimeout(3000);
              await takeScreenshot("after_booking");

              // Check if booking was successful
              const pageContent = await activePage.content();
              const successIndicators = ["success", "confirmed", "booked", "payment", "proceed"];
              const isSuccess = successIndicators.some(ind => pageContent.toLowerCase().includes(ind));

              if (isSuccess) {
                booked = true;
                await db.insert(bookingAttempts).values({
                  status: "success",
                  date: selectedDate,
                  time: selectedTime,
                  message: "Slot booked successfully!",
                });
                await log("success", `SUCCESS! Slot booked for ${selectedDate} at ${selectedTime}`, { date: selectedDate, time: selectedTime });

                // Auto proceed to payment if enabled
                if (settings?.autoProceedToPayment) {
                  await log("info", "Auto-proceeding to payment...");
                  await activePage.waitForTimeout(2000);
                  await Promise.race([
                    activePage.click('button:has-text("Payment"), button:has-text("Pay"), button:has-text("Next"), a:has-text("Payment"), a:has-text("Pay")'),
                  ]);
                  await activePage.waitForTimeout(3000);
                  await takeScreenshot("payment_page");
                  await log("success", "Navigated to payment page!");
                }

                break;
              } else {
                await log("warn", "Booking may have failed, retrying...");
              }
            } else {
              await log("info", "No available times for selected date");
            }
          } else {
            await log("info", "No available dates found");
          }
        } else {
          // Try clicking on calendar elements
          const calendarElements = await activePage.$$('[class*="calendar"], [class*="slot"], td, [role="gridcell"]');
          if (calendarElements.length > 0) {
            for (const el of calendarElements.slice(0, 10)) {
              const isClickable = await el.evaluate(e => {
                const style = window.getComputedStyle(e);
                return style.cursor === "pointer" && !e.hasAttribute("disabled");
              });
              if (isClickable) {
                await el.click();
                await activePage.waitForTimeout(2000);
                await takeScreenshot(`calendar_click_${attemptCount}`);
                break;
              }
            }
          }
        }
      } catch (error) {
        await log("error", `Error during attempt ${attemptCount}: ${error instanceof Error ? error.message : String(error)}`);
      }

      if (!booked) {
        await log("info", `Waiting ${retryInterval / 1000}s before next attempt...`);
        await activePage.waitForTimeout(retryInterval);

        // Refresh page to get latest slots
        try {
          await activePage.reload({ waitUntil: "networkidle", timeout: 30000 });
          await activePage.waitForTimeout(2000);
        } catch {
          await log("warn", "Page refresh failed");
        }
      }
    }

    if (!booked && !shouldStop) {
      await log("warn", `Max retries (${maxRetries}) reached without booking`);
      await db.insert(bookingAttempts).values({
        status: "failed",
        message: `Max retries (${maxRetries}) reached without finding available slots`,
      });
    }

    if (shouldStop) {
      await log("info", "Automation stopped by user");
    }

  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    await log("error", `Automation error: ${errorMsg}`);
    await db.insert(bookingAttempts).values({
      status: "error",
      message: errorMsg,
    });
    throw error;
  } finally {
    isRunning = false;
    await db.update(automationSettings)
      .set({ isRunning: false })
      .where(eq(automationSettings.id, 1));

    if (activeBrowser) {
      await activeBrowser.close();
      activeBrowser = null;
      activeContext = null;
      activePage = null;
    }
  }
}

export async function stopAutomation() {
  shouldStop = true;
  await log("info", "Stop requested by user");

  if (activeBrowser) {
    await activeBrowser.close();
    activeBrowser = null;
    activeContext = null;
    activePage = null;
  }

  isRunning = false;
  await db.update(automationSettings)
    .set({ isRunning: false })
    .where(eq(automationSettings.id, 1));
}

export function getAutomationStatus() {
  return { isRunning, shouldStop };
}

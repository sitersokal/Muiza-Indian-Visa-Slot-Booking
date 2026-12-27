/**
 * Local mock appointment flow — mirrors the DOM signals the extension
 * detects on the real IVAC journey (login → cloudflare → calendar →
 * confirm → otp → payment → success), plus a no-slot page.
 * No external network access required.
 */
import http from 'http';
import type { AddressInfo } from 'net';

const loginPage = `<!doctype html><html><body>
  <h1>Sign In</h1>
  <input type="email" id="email" placeholder="Email">
  <input type="password" id="password" placeholder="Password">
  <div id="loginError" style="color:red;display:none">Invalid credentials</div>
  <button id="signIn" onclick="document.getElementById('loginError').style.display='block'">Sign In</button>
</body></html>`;

const loginOkPage = `<!doctype html><html><body>
  <h1>Sign In</h1>
  <input type="email" id="email" placeholder="Email">
  <input type="password" id="password" placeholder="Password">
  <button id="signIn" onclick="location.href='/calendar'">Sign In</button>
</body></html>`;

const cloudflarePage = `<!doctype html><html><body>
  <div id="challenge" style="padding:20px;border:1px solid #ccc">Verify you are human — checking your browser</div>
  <button id="solve">simulate human solve</button>
  <script>document.getElementById('solve').onclick=()=>{document.getElementById('challenge').remove();document.body.insertAdjacentHTML('beforeend','<div>ok</div>')};</script>
</body></html>`;

const calendarPage = `<!doctype html><html><body>
  <div class="calendar">
    <table><tr>
      <td class="disabled">10</td><td class="disabled">11</td>
      <td><button class="day">12</button></td>
      <td class="disabled">13</td>
      <td><button class="day">14</button></td>
      <td><button class="day">15</button></td>
    </tr></table>
  </div>
  <button id="continue" onclick="location.href='/confirm'">Continue Booking</button>
</body></html>`;

const emptyCalendarPage = `<!doctype html><html><body>
  <div class="calendar">
    <table><tr><td class="disabled">10</td><td class="disabled">11</td><td class="disabled">12</td></tr></table>
  </div>
  <button id="continue">Continue Booking</button>
</body></html>`;

const confirmPage = `<!doctype html><html><body>
  <div role="dialog"><p>Please confirm your appointment selection</p>
  <button id="ok" onclick="location.href='/otp'">OK</button></div>
</body></html>`;

const otpPage = `<!doctype html><html><body>
  <h1>Enter verification code</h1>
  <p>We have sent an OTP to your phone</p>
  <input autocomplete="one-time-code" id="otp" maxlength="6">
  <button id="verify" onclick="if(document.getElementById('otp').value.length>=6)location.href='/payment'">Verify</button>
</body></html>`;

const paymentPage = `<!doctype html><html><body>
  <h1>Checkout</h1>
  <label><input type="radio" name="method" value="bkash"> bKash</label>
  <label><input type="radio" name="method" value="nagad"> Nagad</label>
  <button id="payNow" onclick="location.href='/success'">Pay Now</button>
</body></html>`;

const successPage = `<!doctype html><html><body>
  <h1>Payment Success</h1>
  <p>Transaction success — payment completed. Invoice number INV-001</p>
</body></html>`;

const ROUTES: Record<string, string> = {
  '/login': loginPage,
  '/login-ok': loginOkPage,
  '/cloudflare': cloudflarePage,
  '/calendar': calendarPage,
  '/empty': emptyCalendarPage,
  '/confirm': confirmPage,
  '/otp': otpPage,
  '/payment': paymentPage,
  '/success': successPage,
};

export interface MockServer {
  url: string;
  close: () => Promise<void>;
}

export function startMockIvac(): Promise<MockServer> {
  const server = http.createServer((req, res) => {
    const path = (req.url || '/').split('?')[0];
    const html = ROUTES[path];
    if (html) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
    } else {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<h1>Not found</h1>');
    }
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;
      resolve({
        url: `http://127.0.0.1:${port}`,
        close: () => new Promise((r) => server.close(() => r())),
      });
    });
  });
}

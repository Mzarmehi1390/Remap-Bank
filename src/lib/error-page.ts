export function renderErrorPage(): string {
  return `<!doctype html>
<html lang="fa" dir="rtl">
  <head>
    <meta charset="utf-8" />
    <title>بارگذاری صفحه ناموفق بود</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      body { font: 15px/1.7 Tahoma, system-ui, -apple-system, sans-serif; background: #15171d; color: #f1f0ec; display: grid; place-items: center; min-height: 100vh; margin: 0; padding: 1.5rem; }
      .card { max-width: 28rem; width: 100%; text-align: center; padding: 2rem; }
      h1 { font-size: 1.25rem; margin: 0 0 0.5rem; }
      p { color: #a6a8b0; margin: 0 0 1.5rem; }
      .actions { display: flex; gap: 0.5rem; justify-content: center; flex-wrap: wrap; }
      a, button { padding: 0.5rem 1rem; border-radius: 0.5rem; font: inherit; cursor: pointer; text-decoration: none; border: 1px solid transparent; }
      .primary { background: #e0a64a; color: #2a1e0c; }
      .secondary { background: transparent; color: #f1f0ec; border-color: #3a3d47; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>بارگذاری صفحه ناموفق بود</h1>
      <p>مشکلی در سرور پیش آمد. صفحه را دوباره بارگذاری کنید یا به صفحه اصلی برگردید.</p>
      <div class="actions">
        <button class="primary" onclick="location.reload()">تلاش مجدد</button>
        <a class="secondary" href="/">صفحه اصلی</a>
      </div>
    </div>
  </body>
</html>`;
}

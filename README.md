# Лабораторна робота 3

## Тема
Розширення Collaborative Grid до рівня Progressive Web App з кешуванням app shell, керованим оновленням кешу та Web Push-сповіщеннями.

## Що зроблено
- Продовжено real-time застосунок з кешованою статистикою.
- Додано service worker для кешування HTML, CSS, JS і manifest.
- Реалізовано версіонований кеш `collaborative-grid-shell-v1`.
- Додано очищення старих кешів при активації service worker.
- Додано Web App Manifest.
- Додано API для збереження push-підписки та endpoint для стартового push.
- Якщо VAPID-ключі не задані, PWA-кешування працює, а push показує пояснення.

## Команди запуску
```powershell
cd C:\Users\kazuto\Desktop\labs_for_git\lab3
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

Відкрити: `http://127.0.0.1:5000`

## Команди для Web Push
```powershell
$env:VAPID_PUBLIC_KEY="your_public_key"
$env:VAPID_PRIVATE_KEY="your_private_key"
$env:VAPID_SUBJECT="mailto:student@example.com"
python app.py
```

## Команди для звіту та скрінів
```powershell
cd C:\Users\kazuto\Desktop\labs_for_git\lab3
.\.venv\Scripts\activate
python app.py
```

Скріни для звіту: Application/Service Workers; Cache Storage; manifest; кнопка push; робота сітки після перезавантаження.

## Git
```powershell
git init
git add .
git commit -m "Лабораторна робота 3: PWA та Web Push"
```

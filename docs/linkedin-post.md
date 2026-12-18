# LinkedIn post – MoneyNest demo video

Pick one version. LinkedIn shows only the first ~2 lines before "…see more", so the hook comes first.

---

## 1. Builder story (best reach)

Every month I got my salary… and by the 20th I had no idea where it went. 💸

So I stopped guessing and built my own app: MoneyNest. 🎥 Here's a full demo.

The idea is simple. Open the app and see one number: how much you can still spend before next salary day.

What it does:

📩 Auto-tracks spending from bank SMS
When your bank texts "Rs.649 debited", MoneyNest reads the amount, bank and UPI ref, then asks you to approve it. OTPs are ignored, and nothing is added without your OK. Credits and refunds go straight to Income.

📊 Salary plan + daily limit
Split your salary into Savings, Bills and Daily spending. The app gives you a daily limit that adjusts as you spend.

🔔 Bill reminders
Rent, EMI, recharge and internet: set them once, get reminded before the due date, and mark them paid in one tap.

🎯 Savings goals
Emergency fund, a new bike, a trip, each with its own progress.

📈 Reports for any month
Budget vs actual, daily spending, categories, payment methods, weekday patterns and a yearly trend. Past months are never lost.

✨ Optional AI analysis
Ask "Where can I save more?" or "Will my money last till salary day?". AI is OFF by default. When you switch it on, only monthly totals are sent, never your name, SMS or personal details.

🔒 Privacy first
No login, no server. It works fully offline and the data stays on your phone, behind a PIN.

The hardest part was getting SMS parsing right. Early versions turned ₹1,120 into ₹112 🙃 Now every Indian bank format I've tested reads correctly.

What would make you actually use a budget app every day? Tell me in the comments 👇 Your feedback decides what I build next.

#BuildInPublic #AndroidDevelopment #PersonalFinance #SideProject #ReactJS #FinTech #MoneyManagement #India

---

## 2. Tech deep-dive (devs & recruiters)

I built a full Android budgeting app from scratch. Here's the demo 🎥 and how it works under the hood.

MoneyNest is an offline-first salary and budget app that turns bank SMS into tracked expenses automatically.

🧱 Stack
• React 19 + TypeScript + Vite + Tailwind CSS
• Capacitor 8 for the Android shell
• Native Java plugin for SMS (BroadcastReceiver + inbox reader)
• Recharts for reports; local notifications for bills and new SMS
• GitHub Actions CI builds and signs the APK on every push

⚙️ Interesting problems I solved
1️⃣ SMS parsing: every Indian bank formats messages differently. I built a parser that detects bank sender IDs, extracts amount, account and UPI ref, skips OTPs, and separates debits from credits. Fixing a regex bug that turned ₹1,120 into ₹112 taught me a lot about testing edge cases.
2️⃣ Human-in-the-loop: nothing is auto-added. Every SMS waits for one-tap approval, so the data stays accurate.
3️⃣ Privacy by design: no backend at all. Data lives on the device, behind a PIN, with CSV, Excel and JSON export.
4️⃣ Optional AI (Gemini): off by default. The app sends a numbers-only monthly summary, and unit tests check that names, SMS text and personal details never leave the phone.

✅ Quality
127 automated checks: unit tests plus end-to-end tests that run the real app, including a simulated Android SMS bridge.

🎥 The demo covers onboarding, the home dashboard, SMS approval, bills, monthly reports, savings goals and AI analysis.

Open to feedback, and to conversations about mobile and full-stack roles. 🤝

#AndroidDevelopment #ReactJS #TypeScript #Capacitor #MobileDevelopment #GitHubActions #BuildInPublic #SoftwareEngineering

---

## 3. Short & punchy

Where did my salary go? 🤔
I built an app to answer that. 🎥 Watch the demo 👇

MoneyNest: Plan · Save · Grow 🌱

✅ Reads bank SMS → tracks spending automatically (with your approval)
✅ Daily spending limit till next salary day
✅ Bill reminders + savings goals
✅ Monthly reports with charts
✅ Optional AI tips (off by default)
🔒 100% offline: your data never leaves your phone

Built solo with React, TypeScript and native Android.

Would you use it? Comment "YES" and I'll share the beta 👇

#BuildInPublic #Android #PersonalFinance #SideProject #FinTech

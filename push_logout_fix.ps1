cd "D:\FinPilot AI"
git add -- "src/components/auth/AuthProvider.tsx" "src/app/api/auth/logout/route.ts"
git commit -m "fix(auth): gracefully clear session and redirect on logout even if fetch fails"
git push origin main


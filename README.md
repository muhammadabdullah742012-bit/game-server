# Game Server — Render par lagana

Ye tumhari game ka online server hai: Battle Royale aur Clash Squad ki
auto matchmaking, code wala room (maximum 4 players, sirf host invite
kar sakta hai), chat, aur Top 100 leaderboard (sirf Battle Royale score).

## Render par setup (free)

1. Render account mein login karo: https://render.com
2. Upar **New +** button dabao, phir **Web Service** select karo.
3. Code lagane ke 2 tareeqay hain:
   - **GitHub se:** ye folder apni GitHub repo mein daalo, phir Render
     mein woh repo select karo.
   - Ya Render jo option de, us se ye files upload karo.
4. Settings ye rakho:
   - **Name:** `cod-real-game-server` (ya jo marzi)
   - **Runtime / Environment:** Node
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Instance Type / Plan:** **Free**
5. **Create Web Service** dabao. 2-5 minute mein server ban jayega.
6. Upar tumhein server ka link milega, jaisa:
   `https://cod-real-game-server.onrender.com`
7. Ye link Muse ko batao, woh game mein laga dega. Phir asal log
   online khel sakenge.

## Check karna ke server chal raha hai

Browser mein server ka link kholo. Agar ye likha aaye to server theek hai:

```json
{"ok":true,"game":"COD Real Game Server",...}
```

Leaderboard dekhne ke liye link ke aakhir mein `/leaderboard` lagao.

## Free plan ki sach baat

- Free server 15 minute koi na khele to so jata hai. Pehla player
  aaye to jaghne mein takreeban 1 minute lagta hai, phir theek chalega.
- Shuru ke players aur test ke liye free kaafi hai. Jab users barhenge
  to bara plan lena hoga.
- Leaderboard file mein save hota hai. Free server restart ho to purana
  leaderboard saaf ho sakta hai — shuru mein ye theek hai, baad mein
  database laga lenge.

## Files

- `server.js` — poora server (matchmaking, room, chat, leaderboard)
- `package.json` — Render ko batata hai ke server kaise chalana hai
- `README.md` — ye guide

Koi password ya secret is package mein nahi hai. Apna Render password
kisi ko chat mein mat bhejna.

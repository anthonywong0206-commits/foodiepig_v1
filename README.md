# 為食豬｜西遊記中華文化日

純 HTML、CSS、JavaScript / Canvas 2D 的靜態網頁遊戲。無需帳戶、API、資料庫、npm 或外部 CDN。支援電腦、手機直向／橫向及 iPad。

## 本機離線
解壓整個 ZIP，保留 `assets` 資料夾、`index.html`、`styles.css` 和 `game.js` 的相對位置，雙擊 `index.html`。最高分儲存在當前瀏覽器的 localStorage（瀏覽器可能限制 file:// 本機儲存）。

## GitHub
建立新的 repository（例如 foodie-pig），把解壓後的**專案內所有檔案**上傳到 repository 根目錄，包括 `.nojekyll`。GitHub Pages 可在 Settings > Pages 設定 Deploy from a branch，選 main / (root)。

## Vercel
1. 從 Vercel 選 Add New > Project，匯入上述 GitHub repository。
2. Framework 選 Other；Root Directory 選 repository 根目錄；Build Command 留空；Output Directory 選 `.` 或 Vercel 偵測的靜態根目錄。無需環境變數。
3. Deploy 後分享 Production 網址（不是受保護的 Preview 連結）。
4. 若參與者遇到 Vercel 登入頁，請檢查專案 Deployment Protection 和團隊設定；程式本身沒有登入或認證功能。管理員可依活動需要設定公開 Production 存取權限。

## 操作
方向鍵／A、D，滑鼠移動，手機拖曳遊戲區或長按左右按鈕。45 秒、3 格生命；500 分達標。第 5 次連擊起雙倍分數；能量滿後 5 秒暴走。失去焦點會自動暫停以保護遊戲進度。P 或 Esc 暫停／繼續。

## 檔案
- index.html：介面及遊戲頁面
- styles.css：響應式畫面
- game.js：遊戲規則、碰撞、動畫、音效與本機紀錄
- assets/：原創插畫與音訊
- vercel.json：Vercel 靜態網站配置

## 自訂遊戲
主選單選「自訂遊戲」後，可以使用簡單／普通／困難的預設，或逐項調整。
- 時間 15–180 秒、生命 1–5 格、目標 50–5000 分。
- 掉落速度與頻率分別為 0.5–2.0 倍；可選擇是否逐漸增加難度、連擊雙倍分數和暴走。
- 九種掉落物可獨立啟用／關閉，調整相對出現權重及得分、扣分、扣血或加時數值。至少需啟用一種食物。
- 「儲存設定」或開始自訂遊戲會儲存於本機瀏覽器；下次進入自訂設定會載入。還原預設後需再次儲存或開始。
- 自訂遊戲成績按每組完整設定分開保存；「再玩一次」使用相同設定。主選單「開始遊戲」仍是原版 45 秒、3 格生命、500 分挑戰，排行榜互不影響。
- 出現率為一般掉落物的抽樣機率，不代表每局精確比例；首件會選擇已啟用的食物。

const { app, BrowserWindow, ipcMain, screen } = require("electron");
const path = require("path");

const URL = "http://localhost:5173";
const stickies = {}; // 지금 열려 있는 포스트잇 창들

// 메모장 메인 창
function createMainWindow() {
  const win = new BrowserWindow({
    width: 1100,
    height: 750,
    title: "내 메모장",
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, "preload.cjs") },
  });
  win.loadURL(URL);
}

// 포스트잇 창 (x, y를 주면 그 위치에 띄우기)
function openSticky(id, x, y) {
  const hasPos = x !== undefined && y !== undefined;

  // 이미 열려 있으면 그 자리로 옮기고 앞으로 가져오기
  if (stickies[id] && !stickies[id].isDestroyed()) {
    if (hasPos) stickies[id].setPosition(Math.round(x), Math.round(y));
    stickies[id].focus();
    return;
  }

  const win = new BrowserWindow({
    width: 280,
    height: 300,
    ...(hasPos ? { x: Math.round(x), y: Math.round(y) } : {}),
    frame: false,       // 창 테두리 없애기
    transparent: true,  // 창을 투명하게 (둥근 모서리용)
    alwaysOnTop: true,  // 항상 다른 창 위에
    skipTaskbar: true,  // 작업표시줄에 안 보이게
    webPreferences: { preload: path.join(__dirname, "preload.cjs") },
  });
  win.loadURL(`${URL}/?sticky=${id}`);
  stickies[id] = win;
  win.on("closed", () => delete stickies[id]);
}

// 📌 버튼을 눌렀을 때
ipcMain.on("open-sticky", (_event, id) => openSticky(String(id)));

// 목록에서 메모를 끌었다 놓았을 때
ipcMain.on("drag-out", (event, id) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const mouse = screen.getCursorScreenPoint(); // 지금 마우스 위치
  const b = win.getBounds();                   // 메모장 창의 위치와 크기

  const inside =
    mouse.x >= b.x && mouse.x <= b.x + b.width &&
    mouse.y >= b.y && mouse.y <= b.y + b.height;

  // 창 바깥에 놓았을 때만 포스트잇 만들기
  if (!inside) openSticky(String(id), mouse.x - 20, mouse.y - 15);
});

app.whenReady().then(createMainWindow);
app.on("window-all-closed", () => app.quit());
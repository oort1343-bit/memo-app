import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import Sticky from "./Sticky.jsx";

// 주소에 ?sticky=번호 가 있으면 포스트잇, 없으면 메모장
const stickyId = new URLSearchParams(window.location.search).get("sticky");

createRoot(document.getElementById("root")).render(
  <StrictMode>
    {stickyId ? <Sticky id={stickyId} /> : <App />}
  </StrictMode>
);
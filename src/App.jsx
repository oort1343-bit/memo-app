import { useState, useEffect, useRef } from "react";
import { copyImage } from "./copyImage.js";

// 메모 종류 3가지
const TYPES = {
  note: { icon: "📝", label: "메모" },
  check: { icon: "✅", label: "체크리스트" },
  code: { icon: "💻", label: "코드" },
  image: { icon: "📷", label: "캡쳐" },
};

// 캡쳐 그림 주소 (electron/main.cjs 에서 등록한 capture:// 주소)
const capUrl = (file) => `capture://img/${file}`;

// 브라우저에 저장된 메모 불러오기
function loadMemos() {
  try {
    const data = JSON.parse(localStorage.getItem("memos")) || [];
    // 예전에 만든 메모는 종류 정보가 없어서 "메모"로 채워줘요
    return data.map((m) => ({ type: "note", title: "", text: "", items: [], ...m }));
  } catch {
    return [];
  }
}

// 왼쪽 목록에 보일 제목
function getTitle(m) {
  if (m.type === "check") return m.title || "새 체크리스트";
  if (m.type === "image") return m.text.split("\n")[0] || "캡쳐 이미지";
  return m.text.split("\n")[0] || (m.type === "code" ? "새 코드" : "새 메모");
}

export default function App() {
  const [memos, setMemos] = useState(loadMemos);
  const [selectedId, setSelectedId] = useState(memos[0]?.id ?? null);
  const [search, setSearch] = useState("");
  const selected = memos.find((m) => m.id === selectedId);
  const memosRef = useRef(memos); // 캡쳐 알림을 받을 때 쓸 "지금 메모 목록"
  memosRef.current = memos;

  // 메모가 바뀔 때마다 자동 저장
  useEffect(() => {
    localStorage.setItem("memos", JSON.stringify(memos));
  }, [memos]);
  
  // 포스트잇에서 고치면 메모장에도 바로 반영
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === "memos") setMemos(loadMemos());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // 📷 캡쳐가 저장되면 캡쳐 메모 만들기
  useEffect(() => {
    if (!window.electronAPI?.onCaptureSaved) return;
    return window.electronAPI.onCaptureSaved((cap) => {
      const m = { id: Date.now(), type: "image", title: "", text: "", items: [], file: cap.file, updatedAt: Date.now() };
      const next = [m, ...memosRef.current];
      // 포스트잇 창이 바로 읽을 수 있게 먼저 저장
      localStorage.setItem("memos", JSON.stringify(next));
      setMemos(next);
      if (cap.action === "pin") {
        window.electronAPI.openSticky(m.id, cap); // 찍은 자리에 그대로 붙이기
      } else {
        setSelectedId(m.id);
        setSearch("");
      }
    });
  }, []);

  // 새 메모 만들기 (종류를 받아서)
  function addMemo(type) {
    const m = { id: Date.now(), type, title: "", text: "", items: [], updatedAt: Date.now() };
    setMemos([m, ...memos]);
      setSelectedId(m.id);
    setSearch("");
  }

  // 지금 보고 있는 메모 내용 바꾸기
  function updateSelected(changes) {
    setMemos(
      memos.map((m) =>
        m.id === selectedId ? { ...m, ...changes, updatedAt: Date.now() } : m
      )
    );
  }

  // 메모 지우기
  function deleteMemo() {
    if (!confirm("이 메모를 지울까요?")) return;
    if (selected?.file) window.electronAPI?.deleteCapture(selected.file); // 그림 파일도 지우기
    const rest = memos.filter((m) => m.id !== selectedId);
    setMemos(rest);
    setSelectedId(rest[0]?.id ?? null);
  }

  // 검색어로 걸러내기
  const q = search.trim().toLowerCase();
  const shown = memos.filter((m) => {
    if (!q) return true;
    const all = [m.title, m.text, ...m.items.map((i) => i.text)].join(" ").toLowerCase();
    return all.includes(q);
  });

  return (
    <div style={styles.page}>
      {/* 왼쪽: 목록 */}
      <aside style={styles.sidebar}>
        <div style={styles.newRow}>
          {Object.entries(TYPES).filter(([type]) => type !== "image").map(([type, t]) => (
            <button key={type} style={styles.newBtn} onClick={() => addMemo(type)}>
              {t.icon}
              <br />
              {t.label}
            </button>
          ))}
          {window.electronAPI && (
            <button
              style={{ ...styles.newBtn, background: "#0ea5e9" }}
              onClick={() => window.electronAPI.startCapture()}
              title="어디서든 Ctrl+Shift+Q 로도 캡쳐할 수 있어요"
            >
              📷
              <br />
              캡쳐
            </button>
          )}
        </div>

        <input
          style={styles.search}
          placeholder="🔍 검색"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        {shown.length === 0 && (
          <p style={styles.empty}>{q ? "검색 결과가 없어요" : "메모가 없어요"}</p>
        )}

        {shown.map((m) => {
          const done = m.items.filter((i) => i.done).length;
          return (
            <div
              key={m.id}
              onClick={() => setSelectedId(m.id)}
draggable={!!window.electronAPI}
onDragEnd={() => window.electronAPI?.dragOut(m.id)}
title="창 밖으로 끌어내면 포스트잇이 돼요"
              style={{
                ...styles.item,
                background: m.id === selectedId ? "#eef2ff" : "transparent",
              }}
            >
              <div style={styles.itemTitle}>
                {TYPES[m.type]?.icon} {getTitle(m)}
              </div>
              <div style={styles.itemDate}>
                {m.type === "check" && m.items.length > 0 && `${done}/${m.items.length} 완료 · `}
                {new Date(m.updatedAt).toLocaleString("ko-KR")}
              </div>
            </div>
          );
        })}
      </aside>

      {/* 오른쪽: 편집 화면 */}
      <main style={styles.editor}>
        {selected ? (
          <>
            <div style={styles.toolbar}>
              <span style={styles.typeLabel}>
                {TYPES[selected.type]?.icon} {TYPES[selected.type]?.label}
              </span>
              <div style={{ display: "flex", gap: 8 }}>
  {window.electronAPI && (
    <button
      style={{ ...styles.delBtn, color: "#4f46e5" }}
      onClick={() => window.electronAPI.openSticky(selected.id)}
    >
      📌 포스트잇
    </button>
  )}
  <button style={styles.delBtn} onClick={deleteMemo}>삭제</button>
</div>
            </div>

            {selected.type === "note" && (
              <textarea
                key={selected.id}
                style={styles.textarea}
                value={selected.text}
                onChange={(e) => updateSelected({ text: e.target.value })}
                placeholder="여기에 메모를 써보세요. 첫 줄이 제목이 돼요."
                autoFocus
              />
            )}
            {selected.type === "check" && (
              <ChecklistEditor key={selected.id} memo={selected} onChange={updateSelected} />
            )}
            {selected.type === "code" && (
              <CodeEditor key={selected.id} memo={selected} onChange={updateSelected} />
            )}
            {selected.type === "image" && (
              <ImageEditor key={selected.id} memo={selected} onChange={updateSelected} />
            )}
          </>
        ) : (
          <p style={styles.empty}>왼쪽 위 버튼으로 새 메모를 만들어보세요</p>
        )}
      </main>
    </div>
  );
}

// ✅ 체크리스트 화면
function ChecklistEditor({ memo, onChange }) {
  const [input, setInput] = useState("");
  const items = memo.items;
  const done = items.filter((i) => i.done).length;

  function addItem() {
    if (!input.trim()) return;
    onChange({ items: [...items, { id: Date.now(), text: input.trim(), done: false }] });
    setInput("");
  }

  function toggle(id) {
    onChange({ items: items.map((i) => (i.id === id ? { ...i, done: !i.done } : i)) });
  }

  function remove(id) {
    onChange({ items: items.filter((i) => i.id !== id) });
  }

  return (
    <div style={styles.checkWrap}>
      <input
        style={styles.titleInput}
        value={memo.title}
        placeholder="체크리스트 제목"
        onChange={(e) => onChange({ title: e.target.value })}
      />

      {items.length > 0 && (
        <div style={styles.progress}>
          <div style={styles.progressBar}>
            <div style={{ ...styles.progressFill, width: `${(done / items.length) * 100}%` }} />
          </div>
          <span>{done} / {items.length}</span>
        </div>
      )}

      {items.map((item) => (
        <div key={item.id} style={styles.checkItem}>
          <label style={styles.checkLabel}>
            <input
              type="checkbox"
              checked={item.done}
              onChange={() => toggle(item.id)}
              style={styles.checkbox}
            />
            <span
              style={{
                textDecoration: item.done ? "line-through" : "none",
                color: item.done ? "#aaa" : "#222",
              }}
            >
              {item.text}
            </span>
          </label>
          <button style={styles.xBtn} onClick={() => remove(item.id)}>✕</button>
        </div>
      ))}

      <input
        style={styles.addInput}
        value={input}
        placeholder="+ 할 일 입력하고 Enter"
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          // 한글 입력 중에 Enter가 두 번 처리되는 문제 막기
          if (e.key === "Enter" && !e.nativeEvent.isComposing) addItem();
        }}
      />

      {done > 0 && (
        <button
          style={styles.clearBtn}
          onClick={() => onChange({ items: items.filter((i) => !i.done) })}
        >
          완료한 항목 지우기
        </button>
      )}
    </div>
  );
}

// 💻 코드 메모 화면
function CodeEditor({ memo, onChange }) {
  const gutterRef = useRef(null);
  const [copied, setCopied] = useState(false);
  const lineCount = memo.text.split("\n").length;

  // Tab 키를 누르면 공백 2칸 넣기
  function handleKeyDown(e) {
    if (e.key !== "Tab") return;
    e.preventDefault();
    const el = e.target;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    onChange({ text: memo.text.slice(0, start) + "  " + memo.text.slice(end) });
    requestAnimationFrame(() => {
      el.selectionStart = el.selectionEnd = start + 2;
    });
  }

  function copyAll() {
    navigator.clipboard.writeText(memo.text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div style={styles.codeWrap}>
      <div style={styles.codeToolbar}>
        <span>{lineCount}줄 · {memo.text.length}자</span>
        <button style={styles.copyBtn} onClick={copyAll}>
          {copied ? "복사됨! ✓" : "전체 복사"}
        </button>
      </div>
      <div style={styles.codeBox}>
        {/* 줄 번호 */}
        <div ref={gutterRef} style={styles.gutter}>
          {Array.from({ length: lineCount }, (_, i) => (
            <div key={i}>{i + 1}</div>
          ))}
        </div>
        <textarea
          style={styles.codeArea}
          value={memo.text}
          wrap="off"
          spellCheck={false}
          autoFocus
          placeholder="// 코드를 붙여넣거나 써보세요. Tab 키로 들여쓰기가 돼요."
          onChange={(e) => onChange({ text: e.target.value })}
          onKeyDown={handleKeyDown}
          onScroll={(e) => {
            gutterRef.current.scrollTop = e.target.scrollTop;
          }}
        />
      </div>
    </div>
  );
}

// 📷 캡쳐 메모 화면
function ImageEditor({ memo, onChange }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    const dataUrl = await window.electronAPI?.readCapture(memo.file);
    if (!dataUrl || !(await copyImage(dataUrl))) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div style={styles.codeWrap}>
      <div style={styles.codeToolbar}>
        <span>{new Date(memo.id).toLocaleString("ko-KR")} 캡쳐</span>
        <button style={styles.copyBtn} onClick={copy}>
          {copied ? "복사됨! ✓" : "📋 이미지 복사"}
        </button>
      </div>
      <div style={styles.imgBox}>
        <img src={capUrl(memo.file)} style={styles.img} alt="캡쳐" />
      </div>
      <textarea
        style={styles.imgNote}
        value={memo.text}
        onChange={(e) => onChange({ text: e.target.value })}
        placeholder="이 캡쳐에 대한 메모 (첫 줄이 제목이 돼요)"
      />
    </div>
  );
}

// 디자인 (색깔, 크기, 여백)
const mono = "Consolas, 'Courier New', monospace";

const styles = {
  page: { position: "fixed", inset: 0, display: "flex", background: "#fafafa", color: "#222", fontFamily: "'Pretendard', 'Malgun Gothic', sans-serif", textAlign: "left" },
  sidebar: { width: 280, background: "#fff", borderRight: "1px solid #e5e5e5", padding: 16, overflowY: "auto", boxSizing: "border-box" },
  newRow: { display: "flex", gap: 6, marginBottom: 12 },
  newBtn: { flex: 1, padding: "8px 0", border: "none", borderRadius: 8, background: "#4f46e5", color: "#fff", fontSize: 13, lineHeight: 1.5, cursor: "pointer" },
  search: { width: "100%", boxSizing: "border-box", padding: "8px 10px", marginBottom: 12, border: "1px solid #ddd", borderRadius: 8, fontSize: 14, background: "#fff", color: "#222", outline: "none" },
  item: { padding: "10px 12px", borderRadius: 8, cursor: "pointer", marginBottom: 4 },
  itemTitle: { fontWeight: 600, fontSize: 15, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  itemDate: { fontSize: 12, color: "#888", marginTop: 4 },
  editor: { flex: 1, display: "flex", flexDirection: "column", padding: 24, minWidth: 0 },
  toolbar: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  typeLabel: { fontSize: 14, color: "#888" },
  delBtn: { padding: "6px 14px", border: "1px solid #ddd", borderRadius: 8, background: "#fff", color: "#d33", cursor: "pointer" },
  textarea: { flex: 1, border: "none", outline: "none", resize: "none", background: "transparent", fontSize: 17, lineHeight: 1.7, color: "#222", fontFamily: "inherit" },
  empty: { color: "#999", textAlign: "center", marginTop: 40 },

  checkWrap: { flex: 1, overflowY: "auto", maxWidth: 640 },
  titleInput: { width: "100%", boxSizing: "border-box", fontSize: 22, fontWeight: 700, border: "none", outline: "none", background: "transparent", color: "#222", marginBottom: 16, fontFamily: "inherit" },
  progress: { display: "flex", alignItems: "center", gap: 10, fontSize: 13, color: "#666", marginBottom: 16 },
  progressBar: { flex: 1, height: 6, background: "#e5e5e5", borderRadius: 3, overflow: "hidden" },
  progressFill: { height: "100%", background: "#10b981", transition: "width 0.3s" },
  checkItem: { display: "flex", alignItems: "center", gap: 10, padding: "8px 4px", borderBottom: "1px solid #eee", fontSize: 16 },
  checkLabel: { flex: 1, display: "flex", alignItems: "center", gap: 10, cursor: "pointer" },
  checkbox: { width: 18, height: 18, cursor: "pointer" },
  xBtn: { border: "none", background: "transparent", color: "#bbb", cursor: "pointer", fontSize: 14 },
  addInput: { width: "100%", boxSizing: "border-box", marginTop: 12, padding: "10px 12px", border: "1px dashed #ccc", borderRadius: 8, fontSize: 15, background: "#fff", color: "#222", outline: "none" },
  clearBtn: { marginTop: 12, border: "none", background: "transparent", color: "#888", cursor: "pointer", fontSize: 13, textDecoration: "underline" },

  codeWrap: { flex: 1, display: "flex", flexDirection: "column", minHeight: 0 },
  codeToolbar: { display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 13, color: "#888", marginBottom: 8 },
  copyBtn: { padding: "6px 12px", border: "1px solid #ddd", borderRadius: 8, background: "#fff", color: "#222", cursor: "pointer" },
  codeBox: { flex: 1, display: "flex", background: "#1e1e1e", borderRadius: 10, overflow: "hidden", minHeight: 0 },
  gutter: { padding: "16px 10px 16px 14px", minWidth: 32, background: "#252526", color: "#6e7681", textAlign: "right", fontFamily: mono, fontSize: 14, lineHeight: "22px", overflow: "hidden", userSelect: "none" },
  imgBox: { flex: 1, minHeight: 0, overflow: "auto", background: "#f0f0f0", borderRadius: 10, padding: 12, textAlign: "center" },
  img: { maxWidth: "100%", boxShadow: "0 2px 8px rgba(0,0,0,0.15)" },
  imgNote: { height: 110, marginTop: 12, padding: 12, border: "1px solid #ddd", borderRadius: 10, outline: "none", resize: "none", background: "#fff", color: "#222", fontSize: 15, lineHeight: 1.6, fontFamily: "inherit" },
  codeArea: { flex: 1, padding: 16, border: "none", outline: "none", resize: "none", background: "transparent", color: "#d4d4d4", fontFamily: mono, fontSize: 14, lineHeight: "22px", whiteSpace: "pre", overflow: "auto", tabSize: 2 },
};
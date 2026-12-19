import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import {
  Header,
  Toolbar,
  SearchBar,
  Sidebar,
  PageView,
  LandingPage,
  Toast,
  AccountModal,
  ExportModal,
  HelpModal,
  PaywallModal,
} from "./redakt-components";
import {
  canExportPdf,
  fetchCurrentAccount,
  getBillingView,
  isBackendConfigured,
  onAccountChange,
  openBillingPortal,
  recordPdfExport,
  requestSignIn,
  signOut,
  startCheckout,
} from "./redakt-billing";
import { ZOOM } from "./redakt-constants";
import { clamp, round2, stripFileExt } from "./redakt-utils";
import {
  loadPdfDocument,
  generateSampleDocument,
  exportRedactedPdf,
  downloadReceipt,
} from "./redakt-services";
import { useHistory, useKeyboardShortcuts, useScrollSpy, useToast } from "./redakt-hooks";
import type {
  AccountState,
  EditorMode,
  ExportOptions,
  PageData,
  RedactionBox,
  RedactionReceipt,
} from "./redakt-types";
import { findOccurrences } from "./src/search";
import { detectSuggestions, type Suggestion } from "./src/review";
import { newRegions, covers } from "./src/regions";
import { ReviewDialog } from "./src/ReviewDialog";
import { useMarking } from "./src/useMarking";

function exportDefaults(filename: string): ExportOptions {
  return { filename, stamp: "none", watermark: "", password: "", generateReceipt: false };
}

export default function RedaktApp() {
  const [pages, setPages] = useState<PageData[]>([]);
  const [documentName, setDocumentName] = useState("");
  const [mode, setMode] = useState<EditorMode>("view");
  const [zoom, setZoom] = useState(1);
  const history = useHistory<RedactionBox[]>([]);
  const boxes = history.state;

  const [loadingMsg, setLoadingMsg] = useState("");
  const loading = useRef<AbortController | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [searchWholeWord, setSearchWholeWord] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<Suggestion[] | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const [lastReceipt, setLastReceipt] = useState<RedactionReceipt | null>(null);
  const [exportOpts, setExportOpts] = useState(() => exportDefaults(""));
  const [accountOpen, setAccountOpen] = useState(false);
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [fileOver, setFileOver] = useState(false);
  const [account, setAccount] = useState<AccountState | null>(null);
  const [saved, setSaved] = useState<RedactionBox[] | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pageRefs = useRef<(HTMLDivElement | null)[]>([]);
  const mainScrollRef = useRef<HTMLDivElement>(null);
  const nextMatch = useRef(0);
  const { toast, show: showToast, clear: clearToast } = useToast();
  const billing = getBillingView(account);
  const activePage = useScrollSpy(mainScrollRef, pageRefs, pages.length);
  const hasDocument = pages.length > 0;
  const unsaved = boxes.length > 0 && boxes !== saved;
  const marking = useMarking(pages, pageRefs, mode, boxes, history.set);
  const imageOnly = useMemo(
    () => pages.flatMap((page, i) => (page.textItems.length ? [] : [i + 1])),
    [pages],
  );
  const counts = useMemo(() => {
    const result = pages.map(() => 0);
    boxes.forEach((box) => result[box.pageIdx]++);
    return result;
  }, [pages, boxes]);

  useEffect(() => () => loading.current?.abort(), []);
  useEffect(() => {
    if (!unsaved) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  function switchMode(next: EditorMode) {
    marking.onCancel();
    setMode(next);
  }
  function changeZoom(direction: number) {
    setZoom((z) => clamp(round2(z + direction * ZOOM.STEP), ZOOM.MIN, ZOOM.MAX));
  }
  function closeSearch() {
    setSearchOpen(false);
    setSearchTerm("");
    nextMatch.current = 0;
  }
  const matches = useMemo(() => {
    if (!searchOpen || !searchTerm.trim()) return [];
    return findOccurrences(pages, searchTerm, { wholeWord: searchWholeWord }).filter((match) =>
      match.boxes.some((target) => !boxes.some((box) => covers(box, target))),
    );
  }, [pages, boxes, searchTerm, searchWholeWord, searchOpen]);
  const highlights = useMemo(
    () =>
      newRegions(
        boxes,
        matches.flatMap((match) => match.boxes),
      ),
    [matches, boxes],
  );
  function nextOccurrence() {
    if (!matches.length) return;
    const match = matches[nextMatch.current++ % matches.length];
    const page = pageRefs.current[match.pageIdx];
    const scroller = mainScrollRef.current;
    if (!page || !scroller) return;
    const rect = page.getBoundingClientRect();
    const frame = scroller.getBoundingClientRect();
    const { x, y } = match.boxes[0];
    scroller.scrollBy({
      left: rect.left + (rect.width * x) / pages[match.pageIdx].width - frame.left - frame.width / 2,
      top: rect.top + (rect.height * y) / pages[match.pageIdx].height - frame.top - frame.height / 2,
    });
  }

  useKeyboardShortcuts((event) => {
    if (!hasDocument || exporting || loading.current || event.altKey) return;
    const key = event.key.toLowerCase();
    if (event.metaKey || event.ctrlKey) {
      if (key === "z" || key === "y") {
        event.preventDefault();
        marking.onCancel();
        if (key === "y" || event.shiftKey) history.redo();
        else history.undo();
      }
      return;
    }
    const modes = { s: "smart", r: "rect", e: "erase" } as const;
    if (key === "s" || key === "r" || key === "e") switchMode(mode === modes[key] ? "view" : modes[key]);
    else if (key === "+" || key === "=") changeZoom(1);
    else if (key === "-") changeZoom(-1);
    else if (key === "?") setHelpOpen(true);
    else if (key === "/") {
      event.preventDefault();
      setSearchOpen(true);
    } else if (key === "escape") {
      if (searchOpen) closeSearch();
      else switchMode("view");
    }
  });

  function mayReplace() {
    return !unsaved || window.confirm("Discard your unexported marks and close this document?");
  }

  function replaceDocument(next: PageData[], name: string) {
    switchMode(!next.length ? "view" : next[0].textItems.length ? "smart" : "rect");
    closeSearch();
    clearToast();
    setSuggestions(null);
    setPages(next);
    setDocumentName(name);
    setZoom(1);
    setSaved(null);
    history.reset([]);
    setLastReceipt(null);
    setExportOpts(exportDefaults(name ? name + "_redacted" : ""));
    setExportOpen(false);
    setExportError("");
    pageRefs.current = [];
    mainScrollRef.current?.scrollTo(0, 0);
  }

  async function openDocument(file?: File) {
    if (loading.current || exporting) return;
    if (file && !file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf") {
      showToast("Choose a PDF file.", "error");
      return;
    }
    if (!mayReplace()) return;
    const controller = new AbortController();
    loading.current = controller;
    clearToast();
    setLoadingMsg(file ? "Opening PDF…" : "Preparing the sample…");
    try {
      const source = file ?? (await generateSampleDocument());
      if (controller.signal.aborted) return;
      const result = await loadPdfDocument(
        source,
        (current, total) => {
          if (!controller.signal.aborted) setLoadingMsg("Rendering page " + current + " of " + total);
        },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      if (!result.length) throw new Error("This PDF has no pages.");
      replaceDocument(result, stripFileExt(source.name) || "document");
      if (result.some((page) => !page.textItems.length)) {
        showToast("Some pages only contain images. Use Draw to mark those pages.");
      }
    } catch (error) {
      if (!controller.signal.aborted)
        showToast(
          error instanceof Error && error.name === "PasswordException"
            ? "This PDF needs a password. Open an unlocked copy to edit it."
            : error instanceof Error
              ? error.message
              : "The PDF could not be opened.",
          "error",
        );
    } finally {
      if (controller === loading.current) {
        loading.current = null;
        setLoadingMsg("");
      }
    }
  }

  const drop = (event: DragEvent) => {
    event.preventDefault();
    setFileOver(false);
    if (!document.querySelector("dialog[open]") && event.dataTransfer.files[0])
      void openDocument(event.dataTransfer.files[0]);
  };

  useEffect(() => {
    let cancelled = false;
    fetchCurrentAccount().then((acc) => {
      if (!cancelled) setAccount(acc);
    });
    const unsub = onAccountChange((acc) => {
      if (!cancelled) setAccount(acc);
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  // After Stripe Checkout returns to ?checkout=success, refresh account.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("checkout") === "success") {
      showToast("Checking your subscription…", "info");
      const refresh = async () => {
        for (let i = 0; i < 6; i++) {
          await new Promise((r) => setTimeout(r, 1000));
          const acc = await fetchCurrentAccount();
          if (acc?.plan === "annual") {
            setAccount(acc);
            showToast("Annual pass active", "success");
            break;
          }
        }
      };
      refresh();
      params.delete("checkout");
      const next = window.location.pathname + (params.toString() ? `?${params}` : "");
      window.history.replaceState({}, "", next);
    } else if (params.get("checkout") === "cancel") {
      showToast("Checkout cancelled", "info");
      params.delete("checkout");
      const next = window.location.pathname + (params.toString() ? `?${params}` : "");
      window.history.replaceState({}, "", next);
    } else if (params.get("billing") === "return") {
      showToast("Billing settings updated", "info");
      fetchCurrentAccount().then(setAccount);
      params.delete("billing");
      const next = window.location.pathname + (params.toString() ? `?${params}` : "");
      window.history.replaceState({}, "", next);
    }
  }, [showToast]);

  const handleRequestSignIn = useCallback(
    async (email: string) => {
      const result = await requestSignIn(email);
      if (!result.ok) throw new Error(result.error);
      if (result.mode === "magic-link") {
        return true;
      } else {
        showToast("Account ready (local mode)", "info");
        const acc = await fetchCurrentAccount();
        setAccount(acc);
        setAccountOpen(false);
        return false;
      }
    },
    [showToast],
  );

  const handleSignOut = useCallback(async () => {
    await signOut();
    setAccount(null);
    setAccountOpen(false);
    showToast("Signed out", "info");
  }, [showToast]);

  const handleOpenPaywall = useCallback(() => {
    setAccountOpen(false);
    setPaywallOpen(true);
  }, []);

  async function handleOpenCheckout() {
    const res = await startCheckout();
    if (!res.ok) throw new Error("Checkout could not open. Please try again.");
  }

  async function handleOpenBillingPortal() {
    const res = await openBillingPortal();
    if (!res.ok) throw new Error("Billing settings could not open. Please try again.");
  }

  function applyRegions(candidates: RedactionBox[]) {
    const fresh = newRegions(boxes, candidates);
    setSuggestions(null);
    if (!fresh.length) return;
    history.set([...boxes, ...fresh]);
    showToast(fresh.length === 1 ? "1 mark added." : fresh.length + " marks added.", "success");
  }

  function review() {
    marking.onCancel();
    const found = detectSuggestions(pages, boxes);
    if (!found.length) {
      showToast(
        imageOnly.length
          ? "No new matches. Use Draw on image-only pages."
          : "No new matches. Check the document manually.",
      );
      return;
    }
    setSuggestions(found);
  }

  function requestExport() {
    if (!boxes.length || exporting) return;
    if (!account) {
      setAccountOpen(true);
      return;
    }
    if (!canExportPdf(account)) {
      setPaywallOpen(true);
      return;
    }
    setExportError("");
    clearToast();
    setExportOpen(true);
  }

  function closeExport() {
    setExportOpen(false);
    setExportOpts((options) => ({ ...options, password: "" }));
  }

  async function handleExport() {
    if (!boxes.length || exporting) return;
    if (!account || !canExportPdf(account)) {
      closeExport();
      requestExport();
      return;
    }
    setExportError("");
    setExporting(true);
    try {
      const result = await exportRedactedPdf(pages, boxes, exportOpts);
      setSaved(boxes);
      setLastReceipt(result.receipt);
      closeExport();
      showToast("Download started for " + result.filename, "success");
      try {
        setAccount(await recordPdfExport(account));
      } catch {
        showToast("PDF downloaded. The account counter could not be updated.", "error");
      }
    } catch (error) {
      setExportError(error instanceof Error ? error.message : "Export failed. Try a smaller document.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div
      className="redakt-app"
      onDrop={drop}
      onDragOver={(event) => {
        event.preventDefault();
        if (event.dataTransfer.types.includes("Files")) setFileOver(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFileOver(false);
      }}
    >
      {fileOver && <div className="drop-overlay">Drop a PDF to open it</div>}
      <Toast toast={toast} />
      <Header
        documentName={documentName}
        accountLabel={billing.accountLabel}
        allowanceLabel={billing.allowanceLabel}
        onHelpClick={() => setHelpOpen(true)}
        onAccountClick={() => setAccountOpen(true)}
        onCloseDocument={() => {
          if (mayReplace()) replaceDocument([], "");
        }}
      />
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,application/pdf"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void openDocument(file);
        }}
      />
      {loadingMsg && (
        <div className="loading" role="status">
          <div>{loadingMsg}</div>
          <button
            className="btn btn-ghost"
            onClick={() => {
              loading.current?.abort();
              loading.current = null;
              setLoadingMsg("");
            }}
          >
            Cancel
          </button>
        </div>
      )}
      {!hasDocument ? (
        <div className="main-scroll">
          <LandingPage
            busy={!!loadingMsg}
            onTrySample={() => void openDocument()}
            onPickFile={() => fileInputRef.current?.click()}
            onUpgradeClick={handleOpenPaywall}
          />
        </div>
      ) : (
        <>
          <Toolbar
            mode={mode}
            zoomPercent={Math.round(zoom * 100)}
            searchOpen={searchOpen}
            markCount={boxes.length}
            canUndo={history.canUndo}
            canRedo={history.canRedo}
            onPickFile={() => fileInputRef.current?.click()}
            onSetMode={switchMode}
            onUndo={history.undo}
            onRedo={history.redo}
            onZoomIn={() => changeZoom(1)}
            onZoomOut={() => changeZoom(-1)}
            onToggleSearch={() => (searchOpen ? closeSearch() : setSearchOpen(true))}
            onAutoRedact={review}
            onExport={requestExport}
            onClearAll={() => history.set([])}
          />
          {searchOpen && (
            <SearchBar
              value={searchTerm}
              count={matches.length}
              onNext={nextOccurrence}
              onChange={(value) => {
                setSearchTerm(value);
                nextMatch.current = 0;
              }}
              onSubmit={() => {
                applyRegions(highlights);
                closeSearch();
              }}
              onClose={closeSearch}
              wholeWord={searchWholeWord}
              onToggleWholeWord={() => {
                setSearchWholeWord((value) => !value);
                nextMatch.current = 0;
              }}
            />
          )}
          <div className="body">
            <Sidebar
              pages={pages}
              activeIndex={activePage}
              boxes={boxes}
              onJumpToPage={(index) => pageRefs.current[index]?.scrollIntoView({ block: "start" })}
            />
            <main className="main-scroll editor" ref={mainScrollRef} aria-label="PDF editor">
              <div className="pages-wrap">
                {pages.map((page, index) => (
                  <PageView
                    key={index}
                    page={page}
                    pageIdx={index}
                    pageCount={pages.length}
                    zoom={zoom}
                    mode={mode}
                    boxes={boxes}
                    matches={highlights}
                    {...marking}
                    containerRef={(el) => {
                      pageRefs.current[index] = el;
                    }}
                    redactionCount={counts[index]}
                  />
                ))}
              </div>
            </main>
          </div>
          <div className="hint-bar">
            <span>
              Page {activePage + 1} of {pages.length}
            </span>
            <span>
              {mode === "smart"
                ? "Select words or drag across a line."
                : mode === "rect"
                  ? "Drag to cover an area."
                  : mode === "erase"
                    ? "Select a mark or drag across several to erase."
                    : "Choose a tool to mark this document."}
            </span>
            {lastReceipt && boxes === saved ? (
              <button className="link" onClick={() => downloadReceipt(lastReceipt)}>
                Save receipt again
              </button>
            ) : (
              <span>{boxes.length > 0 && boxes !== saved ? "Unexported changes" : "On this device"}</span>
            )}
          </div>
        </>
      )}
      {suggestions && (
        <ReviewDialog
          suggestions={suggestions}
          imageOnly={imageOnly}
          onClose={() => setSuggestions(null)}
          onApply={applyRegions}
        />
      )}
      {exportOpen && (
        <ExportModal
          options={exportOpts}
          onChange={setExportOpts}
          onClose={closeExport}
          onExport={handleExport}
          count={boxes.length}
          pages={pages.length}
          busy={exporting}
          error={exportError}
        />
      )}
      {accountOpen && (
        <AccountModal
          account={account}
          backend={isBackendConfigured}
          onClose={() => setAccountOpen(false)}
          onRequestSignIn={handleRequestSignIn}
          onSignOut={handleSignOut}
          onUpgrade={handleOpenPaywall}
          onManageBilling={handleOpenBillingPortal}
        />
      )}
      {paywallOpen && (
        <PaywallModal
          account={account}
          checkoutConfigured={isBackendConfigured}
          onClose={() => setPaywallOpen(false)}
          onOpenAccount={() => {
            setPaywallOpen(false);
            setAccountOpen(true);
          }}
          onCheckout={handleOpenCheckout}
        />
      )}
      {helpOpen && <HelpModal onClose={() => setHelpOpen(false)} />}
    </div>
  );
}

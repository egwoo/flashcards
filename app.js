import { DEFAULT_DECK_ID, addCard, addDeck, deleteCard, getAllDecks, getCardsByDeck } from "./db.js";

const $ = (id) => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element: ${id}`);
  return el;
};

const tabCreate = $("tabCreate");
const tabPractice = $("tabPractice");
const createView = $("createView");
const practiceView = $("practiceView");

const recordBtn = $("recordBtn");
const playRecordingBtn = $("playRecordingBtn");
const recordingStatus = $("recordingStatus");
const audioSupportHint = $("audioSupportHint");

const deckSelectCreate = $("deckSelectCreate");
const newDeckBtn = $("newDeckBtn");

const answerText = $("answerText");
const takePhotoBtn = $("takePhotoBtn");
const answerPhoto = $("answerPhoto");
const photoPreviewWrap = $("photoPreviewWrap");
const photoPreview = $("photoPreview");
const removePhotoBtn = $("removePhotoBtn");

const cameraOverlay = $("cameraOverlay");
const closeCameraBtn = $("closeCameraBtn");
const cameraVideo = $("cameraVideo");
const cameraCanvas = $("cameraCanvas");
const capturePhotoBtn = $("capturePhotoBtn");
const usePhotoBtn = $("usePhotoBtn");

const saveCardBtn = $("saveCardBtn");
const createError = $("createError");
const refreshCardsBtn = $("refreshCardsBtn");
const cardsList = $("cardsList");

const sharedAudio = $("sharedAudio");

const practiceMeta = $("practiceMeta");
const practiceEmpty = $("practiceEmpty");
const practiceCard = $("practiceCard");
const practicePlayBtn = $("practicePlayBtn");
const flipBtn = $("flipBtn");
const nextBtn = $("nextBtn");
const reshuffleBtn = $("reshuffleBtn");
const deckSelectPractice = $("deckSelectPractice");
const answerWrap = $("answerWrap");
const answerTextOut = $("answerTextOut");
const answerImgOut = $("answerImgOut");

let currentAudioUrl = null;
let decks = [];
let selectedDeckId = localStorage.getItem("selectedDeckId") || DEFAULT_DECK_ID;

function stopSharedAudio() {
  sharedAudio.pause();
  sharedAudio.currentTime = 0;
  if (currentAudioUrl) {
    URL.revokeObjectURL(currentAudioUrl);
    currentAudioUrl = null;
  }
  sharedAudio.removeAttribute("src");
}

async function playBlob(blob) {
  if (!(blob instanceof Blob)) return;
  stopSharedAudio();
  currentAudioUrl = URL.createObjectURL(blob);
  sharedAudio.src = currentAudioUrl;
  try {
    await sharedAudio.play();
  } catch {
    // iOS Safari may require a user gesture; ignore.
  }
}

sharedAudio.addEventListener("ended", () => {
  stopSharedAudio();
});

function setCreateError(message) {
  if (!message) {
    createError.hidden = true;
    createError.textContent = "";
    return;
  }
  createError.hidden = false;
  createError.textContent = message;
}

function setActiveTab(tab) {
  stopSharedAudio();
  if (!cameraOverlay.hidden) closeCameraOverlay();
  const isCreate = tab === "create";
  tabCreate.classList.toggle("tab--active", isCreate);
  tabPractice.classList.toggle("tab--active", !isCreate);
  createView.hidden = !isCreate;
  practiceView.hidden = isCreate;
  if (!isCreate) void refreshPractice();
}

tabCreate.addEventListener("click", () => setActiveTab("create"));
tabPractice.addEventListener("click", () => setActiveTab("practice"));

function makeId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function escapeOptionText(text) {
  return String(text ?? "").replaceAll("\u0000", "");
}

function formatDateTime(ms) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString();
  }
}

let recordingStream = null;
let recorder = null;
let recordedChunks = [];
let recordedBlob = null;

let photoBlob = null;
let photoPreviewUrl = null;
let cameraStream = null;
let capturedBlob = null;

function setDeckSelectEnabled(isEnabled) {
  deckSelectCreate.disabled = !isEnabled;
  deckSelectPractice.disabled = !isEnabled;
  newDeckBtn.disabled = !isEnabled;
}

function updateDeckSelects() {
  const setOptions = (select) => {
    while (select.firstChild) select.removeChild(select.firstChild);
    for (const deck of decks) {
      const opt = document.createElement("option");
      opt.value = deck.id;
      opt.textContent = escapeOptionText(deck.name || "Untitled");
      select.append(opt);
    }
  };

  setOptions(deckSelectCreate);
  setOptions(deckSelectPractice);

  if (!decks.some((d) => d.id === selectedDeckId)) {
    selectedDeckId = decks[0]?.id || DEFAULT_DECK_ID;
    localStorage.setItem("selectedDeckId", selectedDeckId);
  }

  deckSelectCreate.value = selectedDeckId;
  deckSelectPractice.value = selectedDeckId;
}

function setSelectedDeck(nextDeckId) {
  stopSharedAudio();
  selectedDeckId = nextDeckId;
  localStorage.setItem("selectedDeckId", selectedDeckId);
  deckSelectCreate.value = selectedDeckId;
  deckSelectPractice.value = selectedDeckId;
  void refreshCards();
  void refreshPractice();
}

async function loadDecks() {
  setDeckSelectEnabled(false);
  try {
    decks = await getAllDecks();
  } catch {
    decks = [];
  }

  if (decks.length === 0) {
    try {
      await addDeck({ id: DEFAULT_DECK_ID, name: "Default", createdAt: Date.now() });
    } catch {
      // ignore
    }

    try {
      decks = await getAllDecks();
    } catch {
      decks = [];
    }
  }

  if (decks.length === 0) {
    decks = [{ id: DEFAULT_DECK_ID, name: "Default", createdAt: 0 }];
  }

  updateDeckSelects();
  setDeckSelectEnabled(true);
}

deckSelectCreate.addEventListener("change", () => setSelectedDeck(deckSelectCreate.value));
deckSelectPractice.addEventListener("change", () => setSelectedDeck(deckSelectPractice.value));

newDeckBtn.addEventListener("click", async () => {
  const name = prompt("New deck name:");
  if (name === null) return;
  const trimmed = name.trim();
  if (!trimmed) return;

  setCreateError("");
  setDeckSelectEnabled(false);

  const deck = {
    id: makeId(),
    name: trimmed.slice(0, 60),
    createdAt: Date.now(),
  };

  try {
    await addDeck(deck);
  } catch {
    setDeckSelectEnabled(true);
    setCreateError("Unable to create deck. Try a different name.");
    return;
  }

  await loadDecks();
  setSelectedDeck(deck.id);
});

function updateCreateControls() {
  const hasAudio = recordedBlob instanceof Blob && recordedBlob.size > 0;
  const hasBack = Boolean(answerText.value.trim()) || photoBlob instanceof Blob;

  playRecordingBtn.disabled = !hasAudio;
  saveCardBtn.disabled = !(hasAudio && hasBack);
}

function canRecordAudio() {
  return Boolean(navigator.mediaDevices?.getUserMedia && globalThis.MediaRecorder);
}

audioSupportHint.hidden = canRecordAudio();

function canUseCamera() {
  return Boolean(navigator.mediaDevices?.getUserMedia);
}

function pickSupportedMimeType() {
  if (!globalThis.MediaRecorder?.isTypeSupported) return "";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/aac",
    "audio/ogg;codecs=opus",
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return "";
}

async function startRecording() {
  setCreateError("");

  if (!canRecordAudio()) {
    setCreateError("Audio recording is not supported in this browser.");
    return;
  }

  if (!globalThis.isSecureContext) {
    setCreateError("Microphone access requires HTTPS (or localhost).");
    return;
  }

  stopSharedAudio();

  recordedChunks = [];
  recordedBlob = null;
  updateCreateControls();

  try {
    recordingStream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (err) {
    setCreateError("Microphone permission was denied.");
    return;
  }

  const mimeType = pickSupportedMimeType();
  try {
    recorder = mimeType ? new MediaRecorder(recordingStream, { mimeType }) : new MediaRecorder(recordingStream);
  } catch (err) {
    setCreateError("Unable to start recording on this device.");
    recordingStream.getTracks().forEach((t) => t.stop());
    recordingStream = null;
    return;
  }

  recorder.addEventListener("dataavailable", (event) => {
    if (event.data && event.data.size > 0) recordedChunks.push(event.data);
  });

  recorder.addEventListener("stop", () => {
    const type = recorder?.mimeType || mimeType || "";
    recordedBlob = new Blob(recordedChunks, { type });
    recordedChunks = [];

    recordingStream?.getTracks().forEach((t) => t.stop());
    recordingStream = null;
    recorder = null;

    recordBtn.textContent = "Start recording";
    recordingStatus.textContent = "Recorded";
    updateCreateControls();
  });

  recorder.start();
  recordBtn.textContent = "Stop recording";
  recordingStatus.textContent = "Recording…";
  updateCreateControls();
}

function stopRecording() {
  try {
    recorder?.stop();
  } catch {
    // ignore
  }
}

recordBtn.addEventListener("click", async () => {
  if (!recorder) {
    await startRecording();
    return;
  }
  stopRecording();
});

playRecordingBtn.addEventListener("click", async () => {
  if (recordedBlob) await playBlob(recordedBlob);
});

answerText.addEventListener("input", () => updateCreateControls());

function setPhotoFromBlob(blob) {
  if (!(blob instanceof Blob) || blob.size === 0) return;
  answerPhoto.value = "";
  if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
  photoBlob = blob;
  photoPreviewUrl = URL.createObjectURL(blob);
  photoPreview.src = photoPreviewUrl;
  photoPreviewWrap.hidden = false;
  updateCreateControls();
}

answerPhoto.addEventListener("change", () => {
  const file = answerPhoto.files?.[0] ?? null;
  if (!file) return;
  setPhotoFromBlob(file);
});

removePhotoBtn.addEventListener("click", () => {
  answerPhoto.value = "";
  photoBlob = null;
  if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
  photoPreviewUrl = null;
  photoPreview.removeAttribute("src");
  photoPreviewWrap.hidden = true;
  updateCreateControls();
});

function stopCamera() {
  cameraStream?.getTracks().forEach((t) => t.stop());
  cameraStream = null;
  cameraVideo.srcObject = null;
}

function closeCameraOverlay() {
  cameraOverlay.hidden = true;
  stopCamera();
  capturedBlob = null;
  usePhotoBtn.disabled = true;
  cameraCanvas.hidden = true;
  cameraVideo.hidden = false;
}

async function openCameraOverlay() {
  setCreateError("");

  if (!canUseCamera()) {
    setCreateError("Camera is not supported in this browser.");
    return;
  }
  if (!globalThis.isSecureContext) {
    setCreateError("Camera access requires HTTPS (or localhost).");
    return;
  }

  cameraOverlay.hidden = false;
  usePhotoBtn.disabled = true;
  capturedBlob = null;
  cameraCanvas.hidden = true;
  cameraVideo.hidden = false;

  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "environment" },
      audio: false,
    });
  } catch {
    setCreateError("Camera permission was denied.");
    closeCameraOverlay();
    return;
  }

  cameraVideo.srcObject = cameraStream;
  try {
    await cameraVideo.play();
  } catch {
    // ignore
  }
}

takePhotoBtn.addEventListener("click", () => void openCameraOverlay());
closeCameraBtn.addEventListener("click", () => closeCameraOverlay());
cameraOverlay.addEventListener("click", (e) => {
  if (e.target === cameraOverlay) closeCameraOverlay();
});

capturePhotoBtn.addEventListener("click", () => {
  if (!cameraStream) return;
  const w = cameraVideo.videoWidth || 1280;
  const h = cameraVideo.videoHeight || 720;
  cameraCanvas.width = w;
  cameraCanvas.height = h;
  const ctx = cameraCanvas.getContext("2d");
  if (!ctx) return;
  ctx.drawImage(cameraVideo, 0, 0, w, h);

  cameraCanvas.hidden = false;
  cameraVideo.hidden = true;

  cameraCanvas.toBlob(
    (blob) => {
      capturedBlob = blob;
      usePhotoBtn.disabled = !(blob instanceof Blob) || blob.size === 0;
    },
    "image/jpeg",
    0.9,
  );
});

usePhotoBtn.addEventListener("click", () => {
  if (capturedBlob) setPhotoFromBlob(capturedBlob);
  closeCameraOverlay();
});

saveCardBtn.addEventListener("click", async () => {
  setCreateError("");
  const audioBlob = recordedBlob;
  const backText = answerText.value.trim();
  const backPhoto = photoBlob;

  if (!(audioBlob instanceof Blob) || audioBlob.size === 0) {
    setCreateError("Record audio first.");
    return;
  }
  if (!backText && !(backPhoto instanceof Blob)) {
    setCreateError("Add answer text or a photo.");
    return;
  }

  saveCardBtn.disabled = true;

	  const card = {
	    id: makeId(),
	    deckId: selectedDeckId,
	    createdAt: Date.now(),
	    answerText: backText,
	    audioBlob,
	    audioType: audioBlob.type || "",
    photoBlob: backPhoto ?? null,
    photoType: backPhoto?.type ?? "",
  };

  try {
    await addCard(card);
  } catch {
    setCreateError("Unable to save the card. Try reloading the page.");
    updateCreateControls();
    return;
  }

  recordedBlob = null;
  recordedChunks = [];
  recordingStatus.textContent = "Not recording";
  playRecordingBtn.disabled = true;

  answerText.value = "";
  removePhotoBtn.click();

  await refreshCards();
  updateCreateControls();
});

function clearNode(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

function makeListItem(card) {
  const wrap = document.createElement("div");
  wrap.className = "listItem";
  wrap.dataset.cardId = card.id;

  const title = document.createElement("div");
  title.className = "listItem__title";
  title.textContent = card.answerText?.trim() ? card.answerText.trim() : "Photo answer";

  const meta = document.createElement("div");
  meta.className = "listItem__meta";
  meta.textContent = `${formatDateTime(card.createdAt)} · audio${card.photoBlob ? " · photo" : ""}`;

  const row = document.createElement("div");
  row.className = "row row--wrap";

  const playBtn = document.createElement("button");
  playBtn.type = "button";
  playBtn.className = "btn";
  playBtn.textContent = "Play audio";
  playBtn.addEventListener("click", () => playBlob(card.audioBlob));

  const delBtn = document.createElement("button");
  delBtn.type = "button";
  delBtn.className = "btn btn--ghost";
  delBtn.textContent = "Delete";
  delBtn.addEventListener("click", async () => {
    const confirmed = confirm("Delete this card?");
    if (!confirmed) return;
    await deleteCard(card.id);
    await refreshCards();
    await refreshPractice();
  });

  row.append(playBtn, delBtn);
  wrap.append(title, meta, row);
  return wrap;
}

async function refreshCards() {
	  let cards = [];
	  try {
	    cards = await getCardsByDeck(selectedDeckId);
	  } catch {
	    // ignore
	  }

  clearNode(cardsList);
  if (cards.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = "No cards yet.";
    cardsList.append(empty);
    return;
  }

  const frag = document.createDocumentFragment();
  for (const card of cards) frag.append(makeListItem(card));
  cardsList.append(frag);
}

refreshCardsBtn.addEventListener("click", () => void refreshCards());

// Practice

let practiceQueue = [];
let practiceIndex = 0;
let practiceRevealed = false;
let practiceCards = [];

function shuffleInPlace(arr) {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}

function setPracticeEmptyState(isEmpty) {
  practiceEmpty.hidden = !isEmpty;
  practiceCard.hidden = isEmpty;
  practiceMeta.textContent = isEmpty ? "" : practiceMeta.textContent;
}

function renderPracticeCard() {
  const total = practiceQueue.length;
  if (total === 0) {
    setPracticeEmptyState(true);
    return;
  }

  const id = practiceQueue[practiceIndex];
  const card = practiceCards.find((c) => c.id === id);
  if (!card) {
    setPracticeEmptyState(true);
    return;
  }

  practiceMeta.textContent = `Card ${practiceIndex + 1} of ${total}`;
  answerTextOut.textContent = card.answerText?.trim() ? card.answerText.trim() : "";

  if (card.photoBlob instanceof Blob) {
    const url = URL.createObjectURL(card.photoBlob);
    answerImgOut.onload = () => URL.revokeObjectURL(url);
    answerImgOut.src = url;
    answerImgOut.hidden = false;
  } else {
    answerImgOut.hidden = true;
    answerImgOut.removeAttribute("src");
  }

  answerWrap.hidden = !practiceRevealed;
  flipBtn.textContent = practiceRevealed ? "Hide" : "Flip";

  practicePlayBtn.onclick = () => playBlob(card.audioBlob);
}

function resetPracticeQueue(cards) {
  practiceCards = cards;
  practiceQueue = cards.map((c) => c.id);
  shuffleInPlace(practiceQueue);
  practiceIndex = 0;
  practiceRevealed = false;
}

async function refreshPractice() {
  stopSharedAudio();

  let cards = [];
  try {
    cards = await getCardsByDeck(selectedDeckId);
  } catch {
    // ignore
  }

  if (cards.length === 0) {
    setPracticeEmptyState(true);
    return;
  }

  setPracticeEmptyState(false);
  resetPracticeQueue(cards);
  renderPracticeCard();
}

flipBtn.addEventListener("click", () => {
  practiceRevealed = !practiceRevealed;
  renderPracticeCard();
});

nextBtn.addEventListener("click", () => {
  if (practiceQueue.length === 0) return;
  stopSharedAudio();
  practiceIndex = (practiceIndex + 1) % practiceQueue.length;
  practiceRevealed = false;
  renderPracticeCard();
});

reshuffleBtn.addEventListener("click", () => {
  if (practiceCards.length === 0) return;
  stopSharedAudio();
  resetPracticeQueue(practiceCards);
  renderPracticeCard();
});

// Init
async function main() {
  updateCreateControls();
  await loadDecks();
  await refreshCards();

  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    try {
      await navigator.serviceWorker.register("./sw.js");
    } catch {
      // ignore
    }
  }
}

void main();

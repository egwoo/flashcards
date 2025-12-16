const DB_NAME = "flashcards";
const DB_VERSION = 2;
const STORE_CARDS = "cards";
const STORE_DECKS = "decks";

export const DEFAULT_DECK_ID = "default";

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  });
}

export function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = request.result;
      const tx = request.transaction;
      if (!tx) throw new Error("Missing upgrade transaction");

      let cardsStore;
      if (!db.objectStoreNames.contains(STORE_CARDS)) {
        cardsStore = db.createObjectStore(STORE_CARDS, { keyPath: "id" });
      } else {
        cardsStore = tx.objectStore(STORE_CARDS);
      }

      if (!cardsStore.indexNames.contains("createdAt")) {
        cardsStore.createIndex("createdAt", "createdAt", { unique: false });
      }
      if (!cardsStore.indexNames.contains("deckId")) {
        cardsStore.createIndex("deckId", "deckId", { unique: false });
      }

      let decksStore;
      if (!db.objectStoreNames.contains(STORE_DECKS)) {
        decksStore = db.createObjectStore(STORE_DECKS, { keyPath: "id" });
      } else {
        decksStore = tx.objectStore(STORE_DECKS);
      }

      if (!decksStore.indexNames.contains("createdAt")) {
        decksStore.createIndex("createdAt", "createdAt", { unique: false });
      }
      if (!decksStore.indexNames.contains("name")) {
        decksStore.createIndex("name", "name", { unique: false });
      }

      // Ensure there's always at least one deck.
      const addDefaultDeck = () => {
        const addReq = decksStore.add({
          id: DEFAULT_DECK_ID,
          name: "Default",
          createdAt: Date.now(),
        });
        addReq.onerror = (e) => {
          // Ignore duplicates during upgrade.
          e.preventDefault();
          e.stopPropagation();
        };
      };
      addDefaultDeck();

      // Migrate existing cards to include deckId.
      if (event.oldVersion < 2) {
        const cursorReq = cardsStore.openCursor();
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (!cursor) return;
          const value = cursor.value;
          if (!value.deckId) {
            value.deckId = DEFAULT_DECK_ID;
            cursor.update(value);
          }
          cursor.continue();
        };
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Unable to open IndexedDB"));
  });
}

export async function addCard(card) {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE_CARDS, "readwrite");
    const store = tx.objectStore(STORE_CARDS);
    await requestToPromise(store.add(card));
    await txDone(tx);
  } finally {
    db.close();
  }
}

export async function deleteCard(id) {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE_CARDS, "readwrite");
    const store = tx.objectStore(STORE_CARDS);
    await requestToPromise(store.delete(id));
    await txDone(tx);
  } finally {
    db.close();
  }
}

export async function getAllCards() {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE_CARDS, "readonly");
    const store = tx.objectStore(STORE_CARDS);
    const cards = await requestToPromise(store.getAll());
    await txDone(tx);
    cards.sort((a, b) => b.createdAt - a.createdAt);
    return cards;
  } finally {
    db.close();
  }
}

export async function getCardsByDeck(deckId) {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE_CARDS, "readonly");
    const store = tx.objectStore(STORE_CARDS);

    let cards = [];
    if (store.indexNames.contains("deckId")) {
      const idx = store.index("deckId");
      const range = IDBKeyRange.only(deckId);
      cards = await requestToPromise(idx.getAll(range));
    } else {
      cards = await requestToPromise(store.getAll());
      cards = cards.filter((c) => c.deckId === deckId);
    }

    await txDone(tx);
    cards.sort((a, b) => b.createdAt - a.createdAt);
    return cards;
  } finally {
    db.close();
  }
}

export async function addDeck(deck) {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE_DECKS, "readwrite");
    const store = tx.objectStore(STORE_DECKS);
    await requestToPromise(store.add(deck));
    await txDone(tx);
  } finally {
    db.close();
  }
}

export async function getAllDecks() {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE_DECKS, "readonly");
    const store = tx.objectStore(STORE_DECKS);
    const decks = await requestToPromise(store.getAll());
    await txDone(tx);
    decks.sort((a, b) => a.createdAt - b.createdAt);
    return decks;
  } finally {
    db.close();
  }
}

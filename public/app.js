import { createAutosync, openDesk } from "./runtime/client.js";

const seeds = [
  {
    id: "rehearsal-route",
    title: "Review the rehearsal route",
    nextAction: "Confirm the order of the three stops.",
    urgency: "urgent",
    assignee: "guest",
    status: "open",
  },
  {
    id: "supply-note",
    title: "Draft the supply note",
    nextAction: "List the chargers, cards and stands needed for the rehearsal.",
    urgency: "soon",
    assignee: "dot",
    status: "open",
  },
  {
    id: "quiet-station",
    title: "Label the quiet station",
    nextAction: "Print a sign for the table beside the lift.",
    urgency: "normal",
    assignee: "guest",
    status: "open",
  },
  {
    id: "confirm-room",
    title: "Choose the rehearsal room",
    nextAction: "Set aside a room with space for three stations.",
    urgency: "normal",
    assignee: "guest",
    status: "done",
  },
];

const $ = (selector) => document.querySelector(selector);
const urgency = {
  urgent: { label: "Urgent", priority: 0 },
  soon: { label: "Soon", priority: 1 },
  normal: { label: "Normal", priority: 2 },
};
const dateFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});
const filters = Array.from(document.querySelectorAll("[data-filter]"));
const tracks = $("#tracks");
const actions = $("#actions");
const detail = $("#detail");
const editor = $("#editor");
const confirmation = $("#delete-confirm");
const commentForm = $("#comment-form");
const editForm = $("#edit-form");
const newAction = $("#new-action");
const detailError = $("#detail-error");
const editorError = $("#editor-error");
const deleteError = $("#delete-error");
const addAction = $("#add-action");
const closeEditor = $("#close-editor");
const syncStatus = $("#editor-sync-status");
const syncConflicts = $("#editor-conflicts");
const syncRetry = $("#retry-editor");
const useCurrent = $("#use-current");
const keepDraft = $("#keep-draft");
const discardDraft = $("#discard-editor");
const savingMessage = "Saving change…";
const waitMessage = "A change is saving. Try again in a moment.";
const fieldLabels = { title: "Action", nextAction: "Next action", urgency: "Urgency", assignee: "Assigned to" };
const fieldNames = Object.keys(fieldLabels);

let desk;
let items = [];
let filter = "open";
let detailId;
let detailTrigger;
let detailRowIndex;
let editSync;
let composingField;
let pending;
let undoAction;
let noticeTimer;
let activeSlide = 0;
let deckItems = [];
let scrollFrame;
let requestedSlide;
const rowNodes = new Map();
const slideNodes = new Map();

function getItem(id) {
  return items.find((item) => item.id === id);
}

function isDone(item) {
  return item.status === "done";
}

function nameFor(assignee) {
  return assignee === "dot" ? "Dot" : "You";
}

function urgencyFor(level) {
  return Object.hasOwn(urgency, level) ? urgency[level] : urgency.normal;
}

function setUrgency(node, level) {
  node.textContent = urgencyFor(level).label;
  node.dataset.level = level;
}

function setMessage(node, message) {
  node.hidden = !message;
  node.textContent = message;
}

function saveFeedback(message) {
  if (confirmation.open) setMessage(deleteError, message);
  else if (editor.open) setMessage(editorError, message);
  else if (detail.open) setMessage(detailError, message);
  else showNotice(message, undoAction);
}

function working() {
  if (!pending) return false;
  saveFeedback(waitMessage);
  return true;
}

function isConnectedFocusTarget(node) {
  return node?.isConnected && !node.closest("[inert]") && Boolean(node.getClientRects().length);
}

function rowIndex(id) {
  return Array.from(actions.children).indexOf(rowNodes.get(id));
}

function focusNearby(index, selector = ".row-main") {
  const nearby = actions.children[Math.min(Math.max(index, 0), actions.children.length - 1)];
  const target = nearby?.querySelector(selector) ?? filters.find((button) =>
    button.dataset.filter === filter
  );
  target?.focus();
}

function showNotice(message, action) {
  clearTimeout(noticeTimer);
  undoAction = action;
  $("#undo").hidden = !action;
  $("#notice").hidden = !message;
  $("#notice-text").textContent = message;
  if (message && !action) {
    noticeTimer = setTimeout(() => showNotice(""), 4500);
  }
}

function errorMessage(error, fallback) {
  if (error?.status === 401 || error?.status === 403) {
    return "Open the private Site from your signed-in account, then try again.";
  }
  if (error?.status === 409) {
    return "This action changed. Review the latest version before trying again.";
  }
  return fallback;
}

function syncNodes(container, list, nodes, make, update) {
  const visibleIds = new Set(list.map(({ id }) => id));
  for (const [id, node] of nodes) {
    if (!visibleIds.has(id)) {
      node.remove();
      nodes.delete(id);
    }
  }

  let cursor = container.firstElementChild;
  for (const [index, item] of list.entries()) {
    let node = nodes.get(item.id);
    if (!node) {
      node = make(item);
      nodes.set(item.id, node);
    }
    update(node, item, index);
    if (node !== cursor) {
      container.insertBefore(node, cursor);
    }
    cursor = node.nextElementSibling;
  }
}

function makeRow(item) {
  const node = $("#row-template").content.firstElementChild.cloneNode(true);
  node.querySelector(".row-main").addEventListener("click", (event) => {
    openDetail(item.id, event.currentTarget);
  });
  node.querySelector(".check-button").addEventListener("click", (event) => {
    void toggleStatus(item.id, event.currentTarget);
  });
  return node;
}

function updateRow(node, item) {
  const check = node.querySelector(".check-button");
  check.dataset.done = isDone(item);
  check.setAttribute("aria-label", isDone(item) ? `Reopen ${item.title}` : `Complete ${item.title}`);
  node.querySelector(".row-title").textContent = item.title;
  node.querySelector(".owner").textContent = nameFor(item.assignee);
  setUrgency(node.querySelector(".urgency"), item.urgency);
}

function makeSlide(item) {
  const node = $("#slide-template").content.firstElementChild.cloneNode(true);
  node.querySelector(".slide-open").addEventListener("click", (event) => {
    openDetail(item.id, event.currentTarget);
  });
  return node;
}

function updateSlide(node, item, index) {
  node.querySelector(".slide-label").textContent = index === 0 ? "Next action" : "Open action";
  node.querySelector(".owner").textContent = nameFor(item.assignee);
  setUrgency(node.querySelector(".urgency"), item.urgency);
  node.querySelector(".slide-open").textContent = item.title;
  node.querySelector(".slide-instruction").textContent = item.nextAction || "No next step yet.";
}

function drawDeckPosition() {
  $("#slide-position").textContent = `${activeSlide + 1} of ${deckItems.length}`;
  $("#prev").setAttribute("aria-disabled", activeSlide <= 0);
  $("#next").setAttribute("aria-disabled", activeSlide >= deckItems.length - 1);
  for (const [index, item] of deckItems.entries()) {
    const slide = slideNodes.get(item.id);
    const isOffscreen = index !== activeSlide;
    if (isOffscreen && slide.contains(document.activeElement)) {
      tracks.focus({ preventScroll: true });
    }
    slide.inert = isOffscreen;
    slide.setAttribute("aria-hidden", isOffscreen);
    slide.querySelector(".slide-open").tabIndex = isOffscreen ? -1 : 0;
  }
}

function browseSlide(index, motion = "smooth") {
  if (!deckItems.length) return;
  activeSlide = Math.min(Math.max(index, 0), deckItems.length - 1);
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  requestedSlide = activeSlide;
  tracks.scrollTo({
    left: tracks.clientWidth * activeSlide,
    behavior: reduceMotion ? "auto" : motion,
  });
  drawDeckPosition();
}

function renderDeck(openItems) {
  const currentId = deckItems[activeSlide]?.id;
  const changed = openItems.length !== deckItems.length
    || openItems.some((item, index) => deckItems[index]?.id !== item.id);
  deckItems = openItems;
  $("#action-deck").hidden = filter === "done" || openItems.length === 0;
  $("#deck-nav").hidden = deckItems.length <= 1;

  const focusedSlide = document.activeElement?.closest(".slide");
  if (focusedSlide && !openItems.some((item) => slideNodes.get(item.id) === focusedSlide)) {
    if ($("#action-deck").hidden) focusNearby(0);
    else tracks.focus({ preventScroll: true });
  }
  syncNodes(tracks, deckItems, slideNodes, makeSlide, updateSlide);
  if (changed) {
    const sameSlide = openItems.findIndex((item) => item.id === currentId);
    browseSlide(sameSlide === -1 ? 0 : sameSlide, "instant");
  } else {
    drawDeckPosition();
  }
}

function renderActions() {
  const openItems = items.filter((item) => !isDone(item)).sort((left, right) =>
    urgencyFor(left.urgency).priority - urgencyFor(right.urgency).priority
  );
  const doneItems = items.filter(isDone).sort((left, right) =>
    String(right.updatedAt).localeCompare(String(left.updatedAt))
  );
  $("#open-count").textContent = openItems.length;
  $("#done-count").textContent = doneItems.length;
  const visible = filter === "done" ? doneItems : openItems;
  actions.setAttribute("aria-label", `${filter === "done" ? "Completed" : "Open"} actions, ${visible.length}`);
  syncNodes(actions, visible, rowNodes, makeRow, updateRow);
  const emptyMessage = filter === "done" ? "No completed actions yet." : "No open actions.";
  setMessage($("#empty"), visible.length ? "" : emptyMessage);
  renderDeck(openItems);
}

function makeComment(comment) {
  const node = document.createElement("li");
  node.className = "comment";
  const metadata = document.createElement("div");
  metadata.className = "comment-label";
  const author = document.createElement("strong");
  author.textContent = comment.actor === "dot" ? "Dot" : "You";
  metadata.append(author);
  const date = new Date(comment.createdAt);
  if (!Number.isNaN(date.getTime())) {
    const timestamp = document.createElement("time");
    timestamp.dateTime = date.toISOString();
    timestamp.textContent = dateFormatter.format(date);
    metadata.append(timestamp);
  }
  const body = document.createElement("p");
  body.textContent = comment.text;
  node.append(metadata, body);
  return node;
}

function renderDetail() {
  const item = getItem(detailId);
  if (!item) {
    if (detail.open && pending !== "delete") {
      if (editor.open && editSync?.state.dirty.length) return;
      if (editor.open) finishEditor();
      if (confirmation.open) confirmation.close();
      detail.close();
      showNotice("This action was removed.");
    }
    return;
  }
  $("#detail-title").textContent = item.title;
  $("#detail-instruction").textContent = item.nextAction || "No next step yet.";
  $("#detail-owner").textContent = nameFor(item.assignee);
  $("#detail-status").textContent = isDone(item) ? "Done" : "Open";
  $("#task-toggle").textContent = isDone(item) ? "Reopen action" : "Mark done";
  $("#delegate-action").hidden = isDone(item);
  $("#delegate-label").textContent = item.assignee === "dot" ? "Assign to me" : "Assign to Dot";
  setUrgency($("#detail-urgency"), item.urgency);

  const list = $("#comments");
  const comments = item.comments ?? [];
  const signature = JSON.stringify(comments);
  if (list.dataset.signature !== signature) {
    list.replaceChildren(...comments.map(makeComment));
    list.dataset.signature = signature;
  }
  $("#follow-empty").hidden = comments.length > 0;
}

function render() {
  if (!desk) return;
  renderActions();
  if (detailId) renderDetail();
}

async function connect() {
  setMessage($("#connection"), "Loading actions…");
  $("#retry").hidden = true;
  try {
    desk = await openDesk({
      kind: "actions",
      seeds,
      onChange(nextItems) {
        items = nextItems;
        editSync?.observe(getItem(detailId));
        render();
      },
    });
    items = desk.items;
    setMessage($("#connection"), "");
    $("#workspace").hidden = false;
    newAction.disabled = false;
    render();
  } catch (error) {
    setMessage($("#connection"), errorMessage(error, "Couldn't load your actions."));
    $("#retry").hidden = false;
  }
}

function openDetail(id, trigger) {
  if (working() || !getItem(id)) return;
  detailId = id;
  detailTrigger = trigger;
  detailRowIndex = rowIndex(id);
  commentForm.reset();
  setMessage($("#detail-error"), "");
  renderDetail();
  detail.showModal();
}

function openEditor(item) {
  if (working()) return;
  editForm.reset();
  setMessage(editorError, "");
  $("#editor-title").textContent = item ? "Edit action" : "New action";
  closeEditor.textContent = item ? "Done" : "Cancel";
  addAction.hidden = Boolean(item);
  $("#editor-sync").hidden = !item;
  for (const field of fieldNames) editForm.elements[field].disabled = false;
  if (item) {
    editSync = createAutosync({ desk, item, onState: renderEditorSync });
    renderEditorSync(editSync.state);
  }
  editor.showModal();
}

function editorValue(item, field) {
  if (field === "urgency") return Object.hasOwn(urgency, item.urgency) ? item.urgency : "normal";
  if (field === "assignee") return item.assignee === "dot" ? "dot" : "guest";
  return item[field] ?? "";
}

function renderEditorSync(state) {
  const { status, item, authoritative, conflicts } = state;
  for (const field of fieldNames) {
    const input = editForm.elements[field];
    const value = editorValue(item, field);
    if (field !== composingField && input.value !== value
      && (input !== document.activeElement || input.value.trim() !== value)) {
      input.value = value;
    }
    input.disabled = status === "deleted";
  }
  const messages = {
    saved: "Up to date.",
    pending: "Waiting to sync…",
    saving: "Syncing changes…",
    invalid: "Enter an action and a next step to sync your edits.",
    error: errorMessage(state.error, state.error?.confirmedRejection
      ? "Couldn't sync changes. Try again."
      : "Couldn't confirm sync. Try again to check."),
    conflict: "This action changed while you were editing it. Review the current values below.",
    deleted: "This action was removed. Your draft is still shown here.",
  };
  syncStatus.toggleAttribute("data-issue", ["invalid", "error", "conflict", "deleted"].includes(status));
  if (syncStatus.textContent !== messages[status]) syncStatus.textContent = messages[status];
  syncRetry.hidden = status !== "error";
  useCurrent.hidden = keepDraft.hidden = status !== "conflict";
  discardDraft.hidden = !["invalid", "error", "deleted"].includes(status);
  discardDraft.textContent = status === "error" && !state.error?.confirmedRejection
    ? "Close without confirmation" : "Discard unsaved draft";
  syncConflicts.hidden = status !== "conflict";
  if (status === "conflict") {
    syncConflicts.replaceChildren(...conflicts.flatMap((field) => {
      const label = document.createElement("dt");
      const value = document.createElement("dd");
      const current = editorValue(authoritative, field);
      label.textContent = fieldLabels[field];
      value.textContent = field === "urgency" ? urgencyFor(current).label
        : field === "assignee" ? nameFor(current) : current;
      return [label, value];
    }));
  }
}

function finishEditor() {
  editSync?.close();
  editSync = undefined;
  composingField = undefined;
  editor.close();
}

async function leaveEditor() {
  if (working()) return;
  const sync = editSync;
  if (!sync || (await sync.flush() && editSync === sync)) finishEditor();
}

async function transact(operation, task, onError) {
  if (working()) return;
  pending = operation;
  saveFeedback(savingMessage);
  try {
    await task();
  } catch (error) {
    onError(error);
  } finally {
    pending = null;
    for (const feedback of [detailError, editorError, deleteError]) {
      if (feedback.textContent === savingMessage || feedback.textContent === waitMessage) {
        setMessage(feedback, "");
      }
    }
  }
}

async function toggleStatus(id, trigger) {
  if (working()) return;
  const item = getItem(id);
  if (!item) return;
  const nextStatus = isDone(item) ? "open" : "done";
  const insideDetail = detail.contains(trigger);
  const index = rowIndex(id);
  function restoreRowFocus() {
    if (!insideDetail && !isConnectedFocusTarget(trigger) && document.activeElement === document.body) {
      focusNearby(index, ".check-button");
    }
  }
  setMessage($("#detail-error"), "");
  await transact("status", async () => {
    const updated = await desk.update(id, { status: nextStatus }, item.version);
    if (insideDetail && detail.open && detailId === id) detail.close();
    restoreRowFocus();
    showNotice(nextStatus === "done" ? "Action completed." : "Action reopened.", async () => {
      await desk.update(id, { status: item.status }, updated.version);
    });
  }, (error) => {
    const message = errorMessage(error, "Couldn't change the action status. Try again.");
    if (insideDetail && detail.open && detailId === id) setMessage($("#detail-error"), message);
    else showNotice(message);
    restoreRowFocus();
  });
}

filters.forEach((button) => {
  button.addEventListener("click", () => {
    filter = button.dataset.filter;
    filters.forEach((candidate) => candidate.setAttribute("aria-pressed", candidate === button));
    renderActions();
    if (filter === "open") browseSlide(activeSlide, "instant");
    const count = items.filter((item) => isDone(item) === (filter === "done")).length;
    $("#filter-status").textContent = count === 1 ? "1 action shown." : `${count} actions shown.`;
  });
});

$("#retry").addEventListener("click", () => void connect());
$("#prev").addEventListener("click", () => browseSlide(activeSlide - 1));
$("#next").addEventListener("click", () => browseSlide(activeSlide + 1));
for (const eventName of ["pointerdown", "wheel"]) {
  tracks.addEventListener(eventName, () => { requestedSlide = undefined; }, { passive: true });
}
tracks.addEventListener("scroll", () => {
  if (scrollFrame) return;
  scrollFrame = requestAnimationFrame(() => {
    scrollFrame = 0;
    if (!deckItems.length || !tracks.clientWidth) return;
    const index = Math.min(Math.round(tracks.scrollLeft / tracks.clientWidth), deckItems.length - 1);
    if (requestedSlide !== undefined) {
      if (index !== requestedSlide) return;
      requestedSlide = undefined;
    }
    if (index >= 0 && index !== activeSlide) {
      activeSlide = index;
      drawDeckPosition();
    }
  });
}, { passive: true });
tracks.addEventListener("keydown", (event) => {
  const offset = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
  if (offset) {
    event.preventDefault();
    browseSlide(activeSlide + offset);
  }
});

newAction.addEventListener("click", () => openEditor());
$("#edit-action").addEventListener("click", () => openEditor(getItem(detailId)));
for (const [modal, closeButton] of [
  [detail, $("#detail-back")],
  [confirmation, $("#cancel-delete")],
]) {
  closeButton.addEventListener("click", () => {
    if (!working()) modal.close();
  });
  modal.addEventListener("cancel", (event) => {
    if (working()) event.preventDefault();
  });
}
closeEditor.addEventListener("click", () => void leaveEditor());
editor.addEventListener("cancel", (event) => {
  event.preventDefault();
  void leaveEditor();
});
syncRetry.addEventListener("click", () => void editSync?.retry());
useCurrent.addEventListener("click", () => void editSync?.resolve("discard"));
keepDraft.addEventListener("click", () => void editSync?.resolve("keep"));
discardDraft.addEventListener("click", () => {
  finishEditor();
  renderDetail();
});
detail.addEventListener("close", () => {
  if (detail.open) return;
  detailId = null;
  if (isConnectedFocusTarget(detailTrigger)) detailTrigger.focus();
  else focusNearby(detailRowIndex);
});

$("#undo").addEventListener("click", () => {
  if (!undoAction) return;
  const undo = undoAction;
  void transact("undo", async () => {
    await undo();
    showNotice("Change undone.");
  }, (error) => showNotice(errorMessage(error, "Couldn't undo the change.")));
});
$("#task-toggle").addEventListener("click", (event) => {
  void toggleStatus(detailId, event.currentTarget);
});

for (const field of fieldNames) {
  const input = editForm.elements[field];
  const event = input instanceof HTMLSelectElement ? "change" : "input";
  function syncField() {
    const value = input.value.trim();
    editSync?.set(field, value, { valid: Boolean(value) && input.validity.valid });
  }
  input.addEventListener(event, () => {
    if (field !== composingField) syncField();
  });
  if (event === "input") {
    input.addEventListener("compositionstart", () => { composingField = field; });
    input.addEventListener("compositionend", () => {
      composingField = undefined;
      syncField();
    });
  }
}

editForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (editSync || working()) return;
  const data = new FormData(editForm);
  const fields = {
    title: data.get("title").trim(),
    nextAction: data.get("nextAction").trim(),
    urgency: data.get("urgency"),
    assignee: data.get("assignee"),
  };
  const error = $("#editor-error");
  if (!fields.title || !fields.nextAction) {
    setMessage(error, "Enter an action and a next step.");
    return;
  }
  setMessage(error, "");
  void transact("create", async () => {
    const { title, nextAction, urgency, assignee } = editForm.elements;
    title.readOnly = nextAction.readOnly = true;
    urgency.disabled = assignee.disabled = true;
    try {
      await desk.create({ ...fields, status: "open" });
      if (filter !== "open") filters[0].click();
      finishEditor();
      showNotice("Action added.");
    } finally {
      title.readOnly = nextAction.readOnly = false;
      urgency.disabled = assignee.disabled = false;
    }
  }, (failure) => {
    const fallback = failure?.confirmedRejection
      ? "Couldn't save the action. Try again."
      : "Couldn't confirm the action was saved. Try again with the same details.";
    setMessage(error, errorMessage(failure, fallback));
  });
});

commentForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (working() || !detailId) return;
  const input = $("#comment-text");
  const draft = input.value;
  const text = draft.trim();
  if (!text) {
    setMessage($("#detail-error"), "Enter a follow-up before posting.");
    return;
  }
  const id = detailId;
  setMessage($("#detail-error"), "");
  void transact("comment", async () => {
    await desk.comment(id, text);
    if (detailId === id && input.value === draft) input.value = "";
  }, (error) => {
    if (detailId === id) {
      setMessage($("#detail-error"), errorMessage(error, "Couldn't post the follow-up. Try again."));
    } else {
      showNotice(errorMessage(error, "Couldn't post the follow-up."));
    }
  });
});

$("#delegate-action").addEventListener("click", () => {
  if (working()) return;
  const item = getItem(detailId);
  if (!item || isDone(item)) return;
  const assignee = item.assignee === "dot" ? "guest" : "dot";
  setMessage($("#detail-error"), "");
  void transact("assign", async () => {
    await desk.update(item.id, { assignee }, item.version);
  }, (error) => {
    const message = errorMessage(error, "Couldn't assign the action. Try again.");
    if (detailId === item.id) setMessage($("#detail-error"), message);
    else showNotice(message);
  });
});

let deleteTarget;
$("#delete-action").addEventListener("click", () => {
  if (working()) return;
  deleteTarget = getItem(detailId);
  if (!deleteTarget) return;
  $("#delete-description").textContent = `“${deleteTarget.title}” and its follow-ups will be removed.`;
  setMessage($("#delete-error"), "");
  confirmation.showModal();
});
$("#confirm-delete").addEventListener("click", () => {
  if (!deleteTarget) return;
  const target = deleteTarget;
  void transact("delete", async () => {
    await desk.remove(target.id, target.version);
    confirmation.close();
    detail.close();
    showNotice("Action deleted.");
  }, (error) => {
    setMessage($("#delete-error"), errorMessage(error, "Couldn't delete the action. Try again."));
  });
});

void connect();

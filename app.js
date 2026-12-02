"use strict";

const taskForm = document.querySelector("#task-form");
const taskInput = document.querySelector("#task-input");
const taskList = document.querySelector("#task-list");
const taskCount = document.querySelector("#task-count");
const emptyState = document.querySelector("#empty-state");
const formMessage = document.querySelector("#form-message");
const focusTaskSelect = document.querySelector("#focus-task");
const testModeInput = document.querySelector("#test-mode");
const timerDisplay = document.querySelector("#timer-display");
const timerDuration = document.querySelector("#timer-duration");
const timerStatus = document.querySelector("#timer-status");
const timerStartButton = document.querySelector("#timer-start");
const timerPauseButton = document.querySelector("#timer-pause");
const timerResumeButton = document.querySelector("#timer-resume");
const timerResetButton = document.querySelector("#timer-reset");
const storageMessage = document.querySelector("#storage-message");
const focusRecordList = document.querySelector("#focus-record-list");
const recordsEmpty = document.querySelector("#records-empty");

const STORAGE_KEY = "focusflow.data.v1";
let tasks = [];
let focusRecords = [];
let nextTaskId = 1;
let persistenceBlocked = false;
const timerState = {
  selectedTaskId: null,
  focusTaskId: null,
  status: "idle",
  testMode: false,
  durationMs: 25 * 60 * 1000,
  remainingMs: 25 * 60 * 1000,
  deadline: null,
  intervalId: null,
  session: null,
  completionRecorded: false,
};

function showStorageMessage(message) {
  storageMessage.textContent = message;
  storageMessage.hidden = !message;
}

function isValidSavedData(data) {
  if (
    !data
    || typeof data !== "object"
    || Array.isArray(data)
    || data.version !== 1
    || !Array.isArray(data.tasks)
    || !Array.isArray(data.records)
  ) {
    return false;
  }

  const taskIds = new Set();
  const validTasks = data.tasks.every((task) => {
    if (
      !task
      || !Number.isSafeInteger(task.id)
      || task.id < 1
      || typeof task.text !== "string"
      || !task.text.trim()
      || task.text.length > 200
      || typeof task.completed !== "boolean"
      || taskIds.has(task.id)
    ) {
      return false;
    }

    taskIds.add(task.id);
    return true;
  });

  const validRecords = data.records.every((record) => (
    record
    && typeof record.taskName === "string"
    && Boolean(record.taskName.trim())
    && typeof record.completedAt === "string"
    && Number.isFinite(Date.parse(record.completedAt))
    && Number.isSafeInteger(record.durationSeconds)
    && record.durationSeconds > 0
    && typeof record.testMode === "boolean"
  ));

  return validTasks && validRecords;
}

function loadSavedData() {
  let serializedData;
  try {
    serializedData = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    persistenceBlocked = true;
    showStorageMessage("無法讀取瀏覽器儲存資料；本次操作不會保存。");
    return;
  }

  if (serializedData === null) {
    return;
  }

  let savedData;
  try {
    savedData = JSON.parse(serializedData);
  } catch {
    persistenceBlocked = true;
    showStorageMessage("儲存資料無法解析；為避免覆蓋原資料，已停用自動儲存。");
    return;
  }

  if (!isValidSavedData(savedData)) {
    persistenceBlocked = true;
    showStorageMessage("儲存資料格式無法辨識；為避免覆蓋原資料，已停用自動儲存。");
    return;
  }

  tasks = savedData.tasks.map((task) => ({ ...task }));
  focusRecords = savedData.records.map((record) => ({ ...record }));
  nextTaskId = tasks.reduce((highestId, task) => Math.max(highestId, task.id), 0) + 1;
}

function saveSavedData() {
  if (persistenceBlocked) {
    return;
  }

  const savedData = {
    version: 1,
    tasks,
    records: focusRecords,
  };

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(savedData));
    showStorageMessage("");
  } catch {
    showStorageMessage("無法保存資料；目前頁面仍可繼續使用，請檢查瀏覽器儲存空間或權限。");
  }
}

function isTimerLocked() {
  return timerState.status === "running" || timerState.status === "paused";
}

function isTaskLocked(taskId) {
  return isTimerLocked() && timerState.focusTaskId === taskId;
}

function getTaskById(taskId) {
  return tasks.find((task) => task.id === taskId) || null;
}

function formatRemainingTime(milliseconds) {
  const totalSeconds = Math.ceil(Math.max(0, milliseconds) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function updateSummary() {
  const unfinishedCount = tasks.filter((task) => !task.completed).length;
  taskCount.textContent = `共 ${tasks.length} 項 · 未完成 ${unfinishedCount} 項`;
  emptyState.hidden = tasks.length > 0;
}

function renderFocusRecords() {
  const recentRecords = focusRecords.slice(0, 5);
  focusRecordList.replaceChildren();
  recordsEmpty.hidden = recentRecords.length > 0;

  recentRecords.forEach((record) => {
    const item = document.createElement("li");
    item.className = "record-item";

    const taskName = document.createElement("span");
    taskName.className = "record-name";
    taskName.textContent = record.taskName;

    const details = document.createElement("span");
    details.className = "record-details";

    const duration = document.createElement("span");
    const minutes = Math.floor(record.durationSeconds / 60);
    const seconds = record.durationSeconds % 60;
    duration.textContent = minutes > 0 && seconds === 0
      ? `${minutes} 分鐘`
      : `${record.durationSeconds} 秒`;

    const completedAt = document.createElement("time");
    completedAt.dateTime = record.completedAt;
    completedAt.textContent = new Date(record.completedAt).toLocaleString("zh-TW");
    details.append(duration, completedAt);

    if (record.testMode) {
      const testMode = document.createElement("span");
      testMode.className = "record-mode";
      testMode.textContent = "測試模式";
      details.append(testMode);
    }

    item.append(taskName, details);
    focusRecordList.append(item);
  });
}

function renderTimer() {
  const locked = isTimerLocked();
  const unfinishedTasks = tasks.filter((task) => !task.completed);
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = unfinishedTasks.length
    ? "請選擇未完成的待辦事項"
    : "沒有未完成的待辦事項";
  focusTaskSelect.replaceChildren(placeholder);

  unfinishedTasks.forEach((task) => {
    const option = document.createElement("option");
    option.value = String(task.id);
    option.textContent = task.text;
    focusTaskSelect.append(option);
  });

  focusTaskSelect.value = timerState.selectedTaskId === null
    ? ""
    : String(timerState.selectedTaskId);
  focusTaskSelect.disabled = locked;
  testModeInput.checked = timerState.testMode;
  testModeInput.disabled = locked;
  timerDuration.textContent = timerState.testMode
    ? "測試時間：10 秒"
    : "預設時間：25 分鐘";
  timerDisplay.textContent = formatRemainingTime(timerState.remainingMs);

  if (timerState.status === "running") {
    const task = getTaskById(timerState.focusTaskId);
    timerStatus.textContent = `專注中：${task ? task.text : ""}。任務與模式已鎖定。`;
  } else if (timerState.status === "paused") {
    const task = getTaskById(timerState.focusTaskId);
    timerStatus.textContent = `已暫停：${task ? task.text : ""}。任務與模式仍已鎖定。`;
  } else if (timerState.status === "completed") {
    timerStatus.textContent = "專注完成！本次計時已結束。";
  } else if (unfinishedTasks.length === 0) {
    timerStatus.textContent = "請先新增未完成任務，才能開始專注。";
  } else {
    timerStatus.textContent = "選擇未完成任務後即可開始專注。";
  }

  timerStartButton.hidden = timerState.status !== "idle";
  timerStartButton.disabled = timerState.status !== "idle"
    || !unfinishedTasks.some((task) => task.id === timerState.selectedTaskId);
  timerPauseButton.hidden = timerState.status !== "running";
  timerResumeButton.hidden = timerState.status !== "paused";
  timerResetButton.disabled = timerState.status === "idle"
    && timerState.remainingMs === timerState.durationMs;
}

function renderTasks() {
  if (!isTimerLocked() && timerState.selectedTaskId !== null) {
    const selectedTask = getTaskById(timerState.selectedTaskId);
    if (!selectedTask || selectedTask.completed) {
      timerState.selectedTaskId = null;
    }
  }

  taskList.replaceChildren();

  tasks.forEach((task) => {
    const item = document.createElement("li");
    item.className = "task-item";
    item.classList.toggle("is-complete", task.completed);

    const toggleButton = document.createElement("button");
    toggleButton.className = "task-toggle";
    toggleButton.type = "button";
    toggleButton.setAttribute("aria-label", task.completed ? "恢復未完成" : "標記為完成");
    toggleButton.setAttribute("aria-pressed", String(task.completed));
    toggleButton.disabled = isTaskLocked(task.id);
    toggleButton.addEventListener("click", () => {
      if (isTaskLocked(task.id)) {
        return;
      }
      task.completed = !task.completed;
      saveSavedData();
      renderTasks();
    });

    const taskText = document.createElement("span");
    taskText.className = "task-text";
    taskText.textContent = task.text;

    const deleteButton = document.createElement("button");
    deleteButton.className = "delete-button";
    deleteButton.type = "button";
    deleteButton.textContent = "刪除";
    deleteButton.setAttribute("aria-label", `刪除：${task.text}`);
    deleteButton.disabled = isTaskLocked(task.id);
    deleteButton.addEventListener("click", () => {
      if (isTaskLocked(task.id)) {
        return;
      }
      tasks = tasks.filter((currentTask) => currentTask.id !== task.id);
      saveSavedData();
      renderTasks();
    });

    item.append(toggleButton, taskText, deleteButton);
    taskList.append(item);
  });

  updateSummary();
  renderTimer();
}

function updateTimer() {
  if (timerState.status !== "running" || timerState.deadline === null) {
    return;
  }

  timerState.remainingMs = Math.max(0, timerState.deadline - Date.now());
  timerDisplay.textContent = formatRemainingTime(timerState.remainingMs);

  if (timerState.remainingMs === 0) {
    window.clearInterval(timerState.intervalId);
    timerState.intervalId = null;
    timerState.deadline = null;
    timerState.status = "completed";
    timerState.focusTaskId = null;
    if (!timerState.completionRecorded && timerState.session) {
      timerState.completionRecorded = true;
      focusRecords.unshift({
        taskName: timerState.session.taskName,
        completedAt: new Date().toISOString(),
        durationSeconds: timerState.session.durationSeconds,
        testMode: timerState.session.testMode,
      });
      renderFocusRecords();
      saveSavedData();
    }
    renderTasks();
  }
}

function startTimer() {
  if (timerState.status !== "idle" || timerState.intervalId !== null) {
    return;
  }

  const task = getTaskById(timerState.selectedTaskId);
  if (!task || task.completed) {
    return;
  }

  timerState.focusTaskId = task.id;
  timerState.session = {
    taskName: task.text,
    durationSeconds: timerState.durationMs / 1000,
    testMode: timerState.testMode,
  };
  timerState.completionRecorded = false;
  timerState.remainingMs = timerState.durationMs;
  timerState.deadline = Date.now() + timerState.remainingMs;
  timerState.status = "running";
  timerState.intervalId = window.setInterval(updateTimer, 250);
  renderTasks();
}

function pauseTimer() {
  if (timerState.status !== "running") {
    return;
  }

  updateTimer();
  if (timerState.status !== "running") {
    return;
  }

  window.clearInterval(timerState.intervalId);
  timerState.intervalId = null;
  timerState.remainingMs = Math.max(0, timerState.deadline - Date.now());
  timerState.deadline = null;
  timerState.status = "paused";
  renderTasks();
}

function resumeTimer() {
  if (timerState.status !== "paused") {
    return;
  }

  timerState.deadline = Date.now() + timerState.remainingMs;
  timerState.status = "running";
  timerState.intervalId = window.setInterval(updateTimer, 250);
  renderTasks();
}

function resetTimer() {
  if (timerState.intervalId !== null) {
    window.clearInterval(timerState.intervalId);
  }

  timerState.intervalId = null;
  timerState.deadline = null;
  timerState.status = "idle";
  timerState.focusTaskId = null;
  timerState.session = null;
  timerState.completionRecorded = false;
  timerState.durationMs = timerState.testMode ? 10 * 1000 : 25 * 60 * 1000;
  timerState.remainingMs = timerState.durationMs;
  renderTasks();
}

taskForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const text = taskInput.value.trim();

  if (!text) {
    formMessage.textContent = "請輸入待辦事項後再新增。";
    taskInput.focus();
    return;
  }

  tasks.push({ id: nextTaskId, text, completed: false });
  nextTaskId += 1;
  taskInput.value = "";
  formMessage.textContent = "";
  saveSavedData();
  renderTasks();
  taskInput.focus();
});

focusTaskSelect.addEventListener("change", () => {
  if (isTimerLocked()) {
    return;
  }

  timerState.selectedTaskId = focusTaskSelect.value
    ? Number(focusTaskSelect.value)
    : null;

  if (timerState.status === "completed") {
    timerState.status = "idle";
    timerState.remainingMs = timerState.durationMs;
  }

  renderTimer();
});

testModeInput.addEventListener("change", () => {
  if (isTimerLocked()) {
    testModeInput.checked = timerState.testMode;
    return;
  }

  timerState.testMode = testModeInput.checked;
  timerState.durationMs = timerState.testMode ? 10 * 1000 : 25 * 60 * 1000;
  timerState.remainingMs = timerState.durationMs;
  timerState.status = "idle";
  timerState.focusTaskId = null;
  renderTimer();
});

timerStartButton.addEventListener("click", startTimer);
timerPauseButton.addEventListener("click", pauseTimer);
timerResumeButton.addEventListener("click", resumeTimer);
timerResetButton.addEventListener("click", resetTimer);

taskInput.addEventListener("input", () => {
  if (taskInput.value.trim()) {
    formMessage.textContent = "";
  }
});

loadSavedData();
renderTasks();
renderFocusRecords();

"use strict";

const taskForm = document.querySelector("#task-form");
const taskInput = document.querySelector("#task-input");
const taskList = document.querySelector("#task-list");
const taskCount = document.querySelector("#task-count");
const emptyState = document.querySelector("#empty-state");
const formMessage = document.querySelector("#form-message");

let tasks = [];
let nextTaskId = 1;

function updateSummary() {
  const unfinishedCount = tasks.filter((task) => !task.completed).length;
  taskCount.textContent = `共 ${tasks.length} 項 · 未完成 ${unfinishedCount} 項`;
  emptyState.hidden = tasks.length > 0;
}

function renderTasks() {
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
    toggleButton.addEventListener("click", () => {
      task.completed = !task.completed;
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
    deleteButton.addEventListener("click", () => {
      tasks = tasks.filter((currentTask) => currentTask.id !== task.id);
      renderTasks();
    });

    item.append(toggleButton, taskText, deleteButton);
    taskList.append(item);
  });

  updateSummary();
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
  renderTasks();
  taskInput.focus();
});

taskInput.addEventListener("input", () => {
  if (taskInput.value.trim()) {
    formMessage.textContent = "";
  }
});

renderTasks();

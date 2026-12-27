const form = document.querySelector("#reportForm");
const workspace = document.querySelector("#workspace");
const authPanel = document.querySelector("#authPanel");
const authForm = document.querySelector("#authForm");
const authEmail = document.querySelector("#authEmail");
const authPassword = document.querySelector("#authPassword");
const authStatus = document.querySelector("#authStatus");
const accessPanel = document.querySelector("#accessPanel");
const accessTitle = document.querySelector("#accessTitle");
const accessStatus = document.querySelector("#accessStatus");
const refreshAccessButton = document.querySelector("#refreshAccessButton");
const approvalReviewPanel = document.querySelector("#approvalReviewPanel");
const approvalApplicant = document.querySelector("#approvalApplicant");
const approvalStatus = document.querySelector("#approvalStatus");
const approveRequestButton = document.querySelector("#approveRequestButton");
const rejectRequestButton = document.querySelector("#rejectRequestButton");
const signInButton = document.querySelector("#signInButton");
const signUpButton = document.querySelector("#signUpButton");
const accountBar = document.querySelector("#accountBar");
const accountEmail = document.querySelector("#accountEmail");
const signOutButton = document.querySelector("#signOutButton");
const galleryInput = document.querySelector("#galleryInput");
const cameraInput = document.querySelector("#cameraInput");
const photoList = document.querySelector("#photoList");
const previewPhotos = document.querySelector("#previewPhotos");
const saveStatus = document.querySelector("#saveStatus");
const printButton = document.querySelector("#printButton");
const clearButton = document.querySelector("#clearButton");
const locationButton = document.querySelector("#locationButton");
const todayDateButton = document.querySelector("#todayDateButton");
const previewLogo = document.querySelector("#previewLogo");
const pageNumber = document.querySelector(".report-page-number");
const addWorkItemButton = document.querySelector("#addWorkItemButton");
const workItemsList = document.querySelector("#workItemsList");
const previewWorkItems = document.querySelector("#previewWorkItems");
const addDirectionItemButton = document.querySelector("#addDirectionItemButton");
const directionItemsList = document.querySelector("#directionItemsList");
const previewDirectionItems = document.querySelector("#previewDirectionItems");
const addSafetyItemButton = document.querySelector("#addSafetyItemButton");
const safetyItemsList = document.querySelector("#safetyItemsList");
const previewSafetyItems = document.querySelector("#previewSafetyItems");

const fieldIds = {
  reportDate: "previewDate",
  statementDate: "previewVisitIntroDate",
  location: "previewLocation",
  preparedBy: "previewPreparedBy",
  contractorName: "previewContractorName",
  consultantName: "previewConsultantName",
  workStatus: "previewWorkStatus",
  progressPercent: "previewProgressPercent",
};

let photos = [];
let workItems = [];
let directionItems = [];
let safetyItems = [];
let logoData = "assets/alreef-letterhead.jpeg";
const consultantName = "الريف للاستشارات الهندسية ذ.م.م-ش.ش.و";
const preparedByName = "م.محمد الزعبي";
const legacyTextDraftKey = "siteReportTextDraft";
let textDraftKey = legacyTextDraftKey;
const textDraftLifetime = 24 * 60 * 60 * 1000;
const supabaseUrl = "https://doyyjrmljzxpumemfpyd.supabase.co";
const supabasePublishableKey = "sb_publishable_z2fY_s_nN9GfzPVoAmUCpw_vBO4EIrF";
const appRedirectUrl = "https://mohamed246104.github.io/Site-Reports/";
const supabaseClient = window.supabase?.createClient(supabaseUrl, supabasePublishableKey);
let currentUser = null;
let handledUserId = null;
let cloudSaveTimer = null;
let pendingCloudDraft = null;
let cloudSaveQueue = Promise.resolve();
let approvalToken = new URLSearchParams(window.location.search).get("approval_token");

form.elements.reportDate.value = new Date().toISOString().slice(0, 10);
form.elements.statementDate.value = form.elements.reportDate.value;
form.elements.preparedBy.value = preparedByName;
pageNumber.textContent = "Page 1";

async function readDraft() {
  localStorage.removeItem("siteReportDraft");

  try {
    const saved = localStorage.getItem(textDraftKey);
    if (!saved) return;

    const draft = JSON.parse(saved);
    if (!draft.expiresAt || Date.now() > draft.expiresAt) {
      localStorage.removeItem(textDraftKey);
      return;
    }

    Object.entries(fieldIds).forEach(([fieldName]) => {
      if (draft[fieldName] !== undefined) {
        form.elements[fieldName].value = draft[fieldName];
      }
    });

    if (draft.statementDate !== undefined) {
      form.elements.statementDate.value = draft.statementDate;
    }

    form.elements.consultantName.value = consultantName;
    form.elements.preparedBy.value = preparedByName;
    workItems = (draft.workItems || []).map((item) =>
      typeof item === "string" ? { text: item, image: "" } : { text: item.text || "", image: "" }
    );
    directionItems = (draft.directionItems || []).map((item, index) =>
      typeof item === "string"
        ? { number: String(index + 1), text: item, image: "" }
        : { number: String(index + 1), text: item.text || "", image: "" }
    );
    safetyItems = (draft.safetyItems || []).map((item) =>
      typeof item === "string" ? { text: item, image: "" } : { text: item.text || "", image: "" }
    );
  } catch {
    localStorage.removeItem(textDraftKey);
  }
}

function updatePreview() {
  document.querySelector("#previewProjectNameDetails").textContent =
    form.elements.projectName.value || "—";
  document.querySelector("#previewLocation").textContent =
    form.elements.location.value || "—";
  document.querySelector("#previewPreparedBy").textContent =
    preparedByName;
  document.querySelector("#previewContractorName").textContent =
    form.elements.contractorName.value || "—";
  document.querySelector("#previewConsultantName").textContent =
    form.elements.consultantName.value;
  updateProgressPreview();

  updateDatePreview(form.elements.reportDate.value);
  updateStatementDatePreview(form.elements.statementDate.value);

  renderPhotoEditor();
  renderPhotoPreview();
  renderWorkItems();
  renderDirectionItems();
  renderSafetyItems();
  previewLogo.src = logoData;
  previewLogo.hidden = !logoData;
}

function updateDatePreview(dateValue) {
  document.querySelector("#previewDate").textContent = dateValue
    ? new Intl.DateTimeFormat("ar", { year: "numeric", month: "short", day: "numeric" }).format(
        new Date(`${dateValue}T12:00:00`)
      )
    : "";
}

function updateStatementDatePreview(dateValue) {
  document.querySelector("#previewVisitIntroDate").textContent = dateValue
    ? new Intl.DateTimeFormat("ar", { year: "numeric", month: "short", day: "numeric" }).format(
        new Date(`${dateValue}T12:00:00`)
      )
    : "—";
}

function renderPhotoEditor() {
  photoList.innerHTML = "";

  photos.forEach((photo, index) => {
    const item = document.createElement("div");
    item.className = "photo-item";
    item.innerHTML = `
      <img src="${photo.data}" alt="صورة التقرير ${index + 1}" />
      <label>
        الملاحظة ${index + 1}
        <textarea rows="3" data-photo-index="${index}" placeholder="اكتب ملاحظة للصورة...">${escapeHtml(photo.note)}</textarea>
      </label>
      <button class="remove-photo" type="button" data-remove-index="${index}" aria-label="حذف الصورة">×</button>
    `;
    photoList.appendChild(item);
  });
}

function renderPhotoPreview() {
  previewPhotos.innerHTML = "";

  if (photos.length === 0) {
    previewPhotos.innerHTML =
      '<p class="empty-preview">----------</p>';
    return;
  }

  photos.forEach((photo, index) => {
    const card = document.createElement("div");
    card.className = "preview-photo";
    card.innerHTML = `
      <div class="preview-photo-image">
        <span class="photo-number">صورة ${index + 1}</span>
        <img src="${photo.data}" alt="صورة الموقع ${index + 1}" />
      </div>
      <p>${photo.note ? escapeHtml(photo.note) : `ملاحظة للصورة ${index + 1}`}</p>
    `;
    previewPhotos.appendChild(card);
  });
}

function renderWorkItems() {
  workItemsList.innerHTML = "";

  workItems.forEach((item, index) => {
    const row = document.createElement("div");
    row.className = "direction-item-row";
    row.innerHTML = `
      <span class="work-item-number">${index + 1}</span>
      <div class="direction-item-content">
        <input type="text" value="${escapeHtml(item.text)}" data-work-index="${index}" placeholder="اكتب بندًا للأعمال الجارية..." />
        <label class="direction-image-button">
          إرفاق صورة
          <input type="file" accept="image/*" data-work-image="${index}" />
        </label>
        ${item.image ? `<img class="direction-image-preview" src="${item.image}" alt="صورة بند الأعمال ${index + 1}" />` : ""}
      </div>
      <button class="remove-work-item" type="button" data-remove-work="${index}" aria-label="حذف بند الأعمال">×</button>
    `;
    workItemsList.appendChild(row);
  });

  renderPreviewWorkItems();
}

function renderPreviewWorkItems() {
  previewWorkItems.innerHTML = "";
  if (workItems.length === 0 || workItems.every((item) => item.text.trim() === "" && !item.image)) {
    previewWorkItems.innerHTML =
      '<li class="empty-work-item">----------</li>';
    return;
  }

  workItems.forEach((item, index) => {
    if (item.text.trim() === "" && !item.image) return;
    const listItem = document.createElement("li");
    listItem.className = "direction-preview-item";
    if (item.text.trim()) {
      const text = document.createElement("span");
      text.textContent = `${index + 1}. ${item.text}`;
      listItem.appendChild(text);
    }
    if (item.image) {
      const image = document.createElement("img");
      image.src = item.image;
      image.alt = "صورة بند الأعمال";
      listItem.appendChild(image);
    }
    previewWorkItems.appendChild(listItem);
  });
}

function renderDirectionItems() {
  directionItemsList.innerHTML = "";

  directionItems.forEach((item, index) => {
    if (!item.number) item.number = String(index + 1);
    const row = document.createElement("div");
    row.className = "direction-item-row";
    row.innerHTML = `
      <span class="work-item-number">${index + 1}</span>
      <div class="direction-item-content">
        <input type="text" value="${escapeHtml(item.text)}" data-direction-index="${index}" placeholder="اكتب توجيهًا من الاستشاري..." />
        <label class="direction-image-button">
          إرفاق صورة
          <input type="file" accept="image/*" data-direction-image="${index}" />
        </label>
        ${item.image ? `<img class="direction-image-preview" src="${item.image}" alt="صورة توجيه الاستشاري ${index + 1}" />` : ""}
      </div>
      <button class="remove-direction-item" type="button" data-remove-direction="${index}" aria-label="حذف توجيه الاستشاري">×</button>
    `;
    directionItemsList.appendChild(row);
  });

  renderPreviewDirectionItems();
}

function renderPreviewDirectionItems() {
  previewDirectionItems.innerHTML = "";
  if (directionItems.length === 0 || directionItems.every((item) => item.text.trim() === "" && !item.image)) {
    previewDirectionItems.innerHTML =
      '<li class="empty-work-item">----------</li>';
    return;
  }

  directionItems.forEach((item, index) => {
    if (item.text.trim() === "" && !item.image) return;
    const listItem = document.createElement("li");
    listItem.className = "direction-preview-item";
    if (item.text.trim()) {
      const text = document.createElement("span");
      text.textContent = `${index + 1}. ${item.text}`;
      listItem.appendChild(text);
    }
    if (item.image) {
      const image = document.createElement("img");
      image.src = item.image;
      image.alt = "صورة توجيه الاستشاري";
      listItem.appendChild(image);
    }
    previewDirectionItems.appendChild(listItem);
  });
}

function renderSafetyItems() {
  safetyItemsList.innerHTML = "";

  safetyItems.forEach((item, index) => {
    const row = document.createElement("div");
    row.className = "direction-item-row";
    row.innerHTML = `
      <span class="work-item-number">${index + 1}</span>
      <div class="direction-item-content">
        <input type="text" value="${escapeHtml(item.text)}" data-safety-index="${index}" placeholder="اكتب ملاحظة نظافة أو إجراء أمن وسلامة..." />
        <label class="direction-image-button">
          إرفاق صورة
          <input type="file" accept="image/*" data-safety-image="${index}" />
        </label>
        ${item.image ? `<img class="direction-image-preview" src="${item.image}" alt="صورة ملاحظة السلامة ${index + 1}" />` : ""}
      </div>
      <button class="remove-safety-item" type="button" data-remove-safety="${index}" aria-label="حذف الملاحظة">×</button>
    `;
    safetyItemsList.appendChild(row);
  });

  renderPreviewSafetyItems();
}

function renderPreviewSafetyItems() {
  previewSafetyItems.innerHTML = "";
  if (safetyItems.length === 0 || safetyItems.every((item) => item.text.trim() === "" && !item.image)) {
    previewSafetyItems.innerHTML =
      '<li class="empty-work-item">----------</li>';
    return;
  }

  safetyItems.forEach((item, index) => {
    if (item.text.trim() === "" && !item.image) return;
    const listItem = document.createElement("li");
    listItem.className = "direction-preview-item";
    if (item.text.trim()) {
      const text = document.createElement("span");
      text.textContent = `${index + 1}. ${item.text}`;
      listItem.appendChild(text);
    }
    if (item.image) {
      const image = document.createElement("img");
      image.src = item.image;
      image.alt = "صورة ملاحظة الأمن والسلامة";
      listItem.appendChild(image);
    }
    previewSafetyItems.appendChild(listItem);
  });
}

function updateProgressPreview() {
  const status = form.elements.workStatus.value;
  const statusElement = document.querySelector("#previewWorkStatus");
  statusElement.textContent = status || "—";
  statusElement.dataset.status = status;

  const percentage = Number(form.elements.progressPercent.value);
  const hasPercentage = form.elements.progressPercent.value !== "";
  document.querySelector("#previewProgressPercent").textContent =
    hasPercentage ? `${percentage}%` : "—";
  document.querySelector("#previewProgressBar").style.width =
    hasPercentage ? `${Math.min(100, Math.max(0, percentage))}%` : "0%";
}

function escapeHtml(value) {
  const element = document.createElement("div");
  element.textContent = value;
  return element.innerHTML;
}

function scheduleCloudSave(draft) {
  if (!currentUser) return;
  pendingCloudDraft = draft;
  clearTimeout(cloudSaveTimer);
  cloudSaveTimer = setTimeout(() => {
    void flushCloudSave();
  }, 700);
}

async function flushCloudSave() {
  clearTimeout(cloudSaveTimer);
  cloudSaveTimer = null;
  const draft = pendingCloudDraft;
  pendingCloudDraft = null;
  if (!currentUser || !draft) return;

  const userId = currentUser.id;
  cloudSaveQueue = cloudSaveQueue
    .catch(() => {})
    .then(async () => {
      const { error } = await supabaseClient.from("site_report_drafts").upsert(
        {
          user_id: userId,
          draft,
          updated_at: new Date(draft.savedAt || Date.now()).toISOString(),
          expires_at: new Date(draft.expiresAt).toISOString(),
        },
        { onConflict: "user_id" }
      );
      if (error) throw error;
      if (currentUser?.id === userId) {
        saveStatus.textContent = "تمت مزامنة المسودة النصية مع السحابة لمدة 24 ساعة. الصور لا تُحفظ.";
        saveStatus.dataset.error = "false";
      }
    })
    .catch((error) => {
      console.error("Cloud draft save failed", error);
      if (currentUser?.id === userId) {
        saveStatus.textContent = "تعذرت مزامنة المسودة مع السحابة؛ بقيت على هذا الجهاز.";
        saveStatus.dataset.error = "true";
      }
    });
  await cloudSaveQueue;
}

function saveDraft(showStatus = false) {
  const draft = {
    expiresAt: Date.now() + textDraftLifetime,
    savedAt: Date.now(),
    projectName: form.elements.projectName.value,
    contractorName: form.elements.contractorName.value,
    reportDate: form.elements.reportDate.value,
    statementDate: form.elements.statementDate.value,
    location: form.elements.location.value,
    workStatus: form.elements.workStatus.value,
    progressPercent: form.elements.progressPercent.value,
    workItems: workItems.map((item) => ({ text: item.text })),
    directionItems: directionItems.map((item) => ({ text: item.text })),
    safetyItems: safetyItems.map((item) => ({ text: item.text })),
  };

  try {
    localStorage.setItem(textDraftKey, JSON.stringify(draft));
  } catch {
    saveStatus.textContent = "تعذر حفظ المسودة النصية على هذا الجهاز.";
  }

  scheduleCloudSave(draft);

  if (showStatus) {
    saveStatus.textContent = "تم حفظ البيانات النصية لمدة يوم، والصور لا تُحفظ.";
  }
}

function resizeImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        const maxSize = 4800;
        const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);
        const context = canvas.getContext("2d");
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.96));
      };
      image.onerror = reject;
      image.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function addPhotos(input) {
  const files = [...input.files];
  for (const file of files) {
    if (!file.type.startsWith("image/")) continue;
    try {
      const data = await resizeImage(file);
      photos.push({ data, note: "" });
    } catch {
      saveStatus.textContent = "تعذر قراءة هذه الصورة. جرّب صورة أخرى.";
    }
  }
  input.value = "";
  updatePreview();
  saveDraft();
}

galleryInput.addEventListener("change", () => addPhotos(galleryInput));
cameraInput.addEventListener("change", () => addPhotos(cameraInput));

addWorkItemButton.addEventListener("click", () => {
  workItems.push({ text: "", image: "" });
  renderWorkItems();
  const input = workItemsList.querySelector(`[data-work-index="${workItems.length - 1}"]`);
  if (input) input.focus();
  saveDraft();
});

workItemsList.addEventListener("input", (event) => {
  const input = event.target.closest("[data-work-index]");
  if (!input) return;
  workItems[Number(input.dataset.workIndex)].text = input.value;
  renderPreviewWorkItems();
  saveDraft();
});

workItemsList.addEventListener("change", async (event) => {
  const input = event.target.closest("[data-work-image]");
  if (!input || !input.files[0]) return;

  const index = Number(input.dataset.workImage);
  try {
    workItems[index].image = await resizeImage(input.files[0]);
  } catch {
    saveStatus.textContent = "تعذر قراءة صورة بند الأعمال. جرّب صورة أخرى.";
    return;
  }
  renderWorkItems();
  saveDraft();
});

workItemsList.addEventListener("click", (event) => {
  const removeButton = event.target.closest("[data-remove-work]");
  if (!removeButton) return;
  workItems.splice(Number(removeButton.dataset.removeWork), 1);
  renderWorkItems();
  saveDraft();
});

addDirectionItemButton.addEventListener("click", () => {
  directionItems.push({ number: directionItems.length + 1, text: "", image: "" });
  renderDirectionItems();
  const input = directionItemsList.querySelector(`[data-direction-index="${directionItems.length - 1}"]`);
  if (input) input.focus();
  saveDraft();
});

directionItemsList.addEventListener("input", (event) => {
  const input = event.target.closest("[data-direction-index]");
  if (!input) return;
  directionItems[Number(input.dataset.directionIndex)].text = input.value;
  renderPreviewDirectionItems();
  saveDraft();
});

directionItemsList.addEventListener("change", async (event) => {
  const input = event.target.closest("[data-direction-image]");
  if (!input || !input.files[0]) return;

  const index = Number(input.dataset.directionImage);
  try {
    directionItems[index].image = await resizeImage(input.files[0]);
  } catch {
    saveStatus.textContent = "تعذر قراءة صورة التوجيه. جرّب صورة أخرى.";
    return;
  }
  renderDirectionItems();
  saveDraft();
});

directionItemsList.addEventListener("click", (event) => {
  const removeButton = event.target.closest("[data-remove-direction]");
  if (!removeButton) return;
  directionItems.splice(Number(removeButton.dataset.removeDirection), 1);
  renderDirectionItems();
  saveDraft();
});

addSafetyItemButton.addEventListener("click", () => {
  safetyItems.push({ text: "", image: "" });
  renderSafetyItems();
  const input = safetyItemsList.querySelector(`[data-safety-index="${safetyItems.length - 1}"]`);
  if (input) input.focus();
  saveDraft();
});

safetyItemsList.addEventListener("input", (event) => {
  const input = event.target.closest("[data-safety-index]");
  if (!input) return;
  safetyItems[Number(input.dataset.safetyIndex)].text = input.value;
  renderPreviewSafetyItems();
  saveDraft();
});

safetyItemsList.addEventListener("change", async (event) => {
  const input = event.target.closest("[data-safety-image]");
  if (!input || !input.files[0]) return;

  const index = Number(input.dataset.safetyImage);
  try {
    safetyItems[index].image = await resizeImage(input.files[0]);
  } catch {
    saveStatus.textContent = "تعذر قراءة صورة الملاحظة. جرّب صورة أخرى.";
    return;
  }
  renderSafetyItems();
  saveDraft();
});

safetyItemsList.addEventListener("click", (event) => {
  const removeButton = event.target.closest("[data-remove-safety]");
  if (!removeButton) return;
  safetyItems.splice(Number(removeButton.dataset.removeSafety), 1);
  renderSafetyItems();
  saveDraft();
});

form.addEventListener("input", (event) => {
  if (event.target.matches("[data-photo-index]")) {
    const index = Number(event.target.dataset.photoIndex);
    photos[index].note = event.target.value;
    renderPhotoPreview();
  } else {
    document.querySelector("#previewProjectNameDetails").textContent =
      form.elements.projectName.value || "—";
    document.querySelector("#previewLocation").textContent =
      form.elements.location.value || "—";
    document.querySelector("#previewPreparedBy").textContent =
      preparedByName;
    document.querySelector("#previewContractorName").textContent =
      form.elements.contractorName.value || "—";
    updateProgressPreview();

    updateDatePreview(form.elements.reportDate.value);
    updateStatementDatePreview(form.elements.statementDate.value);
  }
  saveStatus.textContent = "";
  saveDraft();
});

form.elements.workStatus.addEventListener("change", () => {
  updateProgressPreview();
  saveDraft();
});

photoList.addEventListener("click", (event) => {
  const removeButton = event.target.closest("[data-remove-index]");
  if (!removeButton) return;
  photos.splice(Number(removeButton.dataset.removeIndex), 1);
  updatePreview();
  saveDraft();
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  saveDraft(true);
});

clearButton.addEventListener("click", async () => {
  clearTimeout(cloudSaveTimer);
  pendingCloudDraft = null;
  await cloudSaveQueue;
  form.reset();
  form.elements.reportDate.value = new Date().toISOString().slice(0, 10);
  form.elements.statementDate.value = form.elements.reportDate.value;
  photos = [];
  workItems = [];
  directionItems = [];
  safetyItems = [];
  logoData = "assets/alreef-letterhead.jpeg";
  localStorage.removeItem(textDraftKey);
  localStorage.removeItem(legacyTextDraftKey);
  localStorage.removeItem("siteReportDraft");
  if (currentUser) {
    const { error } = await supabaseClient
      .from("site_report_drafts")
      .delete()
      .eq("user_id", currentUser.id);
    if (error) {
      saveStatus.textContent = "تعذر حذف المسودة من السحابة.";
      saveStatus.dataset.error = "true";
      updatePreview();
      return;
    }
  }
  saveStatus.textContent = "تم مسح التقرير.";
  updatePreview();
});

todayDateButton.addEventListener("click", () => {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  form.elements.reportDate.value = `${year}-${month}-${day}`;
  updatePreview();
  saveDraft();
});

locationButton.addEventListener("click", () => {
  if (!navigator.geolocation) {
    window.open("https://maps.google.com/", "_blank", "noopener");
    return;
  }

  locationButton.disabled = true;
  locationButton.textContent = "جارٍ تحديد الموقع...";

  navigator.geolocation.getCurrentPosition(
    (position) => {
      const latitude = position.coords.latitude.toFixed(6);
      const longitude = position.coords.longitude.toFixed(6);
      const location = `${latitude}, ${longitude}`;
      form.elements.location.value = location;
      document.querySelector("#previewLocation").textContent = location;
      saveDraft();
      window.open(
        `https://www.google.com/maps?q=${latitude},${longitude}`,
        "_blank",
        "noopener"
      );

      locationButton.disabled = false;
      locationButton.textContent = "تحديد موقعي";
    },
    () => {
      locationButton.disabled = false;
      locationButton.textContent = "تحديد موقعي";
      window.open("https://maps.google.com/", "_blank", "noopener");
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
  );
});

printButton.addEventListener("click", () => {
  if (form.reportValidity()) {
    saveDraft();
    window.print();
  }
});

function resetReportState() {
  form.reset();
  form.elements.reportDate.value = new Date().toISOString().slice(0, 10);
  form.elements.statementDate.value = form.elements.reportDate.value;
  form.elements.consultantName.value = consultantName;
  form.elements.preparedBy.value = preparedByName;
  photos = [];
  workItems = [];
  directionItems = [];
  safetyItems = [];
  logoData = "assets/alreef-letterhead.jpeg";
  updatePreview();
}

async function syncCloudDraft() {
  const userId = currentUser.id;
  let localDraft = null;
  try {
    const saved = localStorage.getItem(textDraftKey);
    if (saved) {
      localDraft = JSON.parse(saved);
      if (!localDraft.expiresAt || Date.now() >= localDraft.expiresAt) {
        localStorage.removeItem(textDraftKey);
        localDraft = null;
      }
    }
  } catch {
    saveStatus.textContent = "تعذرت قراءة المسودة المحلية للمزامنة.";
    saveStatus.dataset.error = "true";
  }

  const { data, error } = await supabaseClient
    .from("site_report_drafts")
    .select("draft, updated_at, expires_at")
    .eq("user_id", userId)
    .maybeSingle();

  if (currentUser?.id !== userId) return;
  if (error) {
    saveStatus.textContent = "تعذر تحميل المسودة من السحابة.";
    saveStatus.dataset.error = "true";
    return;
  }

  let remoteDraft = null;
  if (data) {
    const expiresAt = Date.parse(data.expires_at);
    if (!Number.isFinite(expiresAt) || Date.now() >= expiresAt) {
      const { error: deleteError } = await supabaseClient
        .from("site_report_drafts")
        .delete()
        .eq("user_id", userId);
      if (deleteError) {
        saveStatus.textContent = "انتهت صلاحية المسودة، لكن تعذر حذفها من السحابة.";
        saveStatus.dataset.error = "true";
        return;
      }
    } else {
      remoteDraft = {
        ...data.draft,
        expiresAt,
        savedAt: Date.parse(data.updated_at) || 0,
      };
    }
  }

  const localSavedAt = localDraft?.savedAt || (localDraft ? localDraft.expiresAt - textDraftLifetime : 0);
  if (remoteDraft && (!localDraft || remoteDraft.savedAt >= localSavedAt)) {
    applyDraft(remoteDraft);
    try {
      localStorage.setItem(textDraftKey, JSON.stringify(remoteDraft));
    } catch {
      saveStatus.textContent = "تم تحميل المسودة، لكن تعذر حفظ نسخة محلية.";
      saveStatus.dataset.error = "true";
    }
    updatePreview();
  } else if (localDraft) {
    scheduleCloudSave(localDraft);
  }
}

async function requestSiteReportApproval(userId) {
  accessTitle.textContent = "بانتظار موافقة الإدارة";
  accessStatus.textContent = "تم تأكيد بريدك. جارٍ إرسال طلب الموافقة إلى المدير...";
  accessPanel.hidden = false;

  const { data, error } = await supabaseClient.rpc("request_site_report_approval");
  if (currentUser?.id !== userId) return;
  if (error) {
    console.error("Approval request failed", error);
    accessStatus.textContent = "تعذر إرسال طلب الموافقة. راجع إعدادات البريد أو حاول لاحقًا.";
    accessStatus.dataset.error = "true";
    return;
  }

  const request = Array.isArray(data) ? data[0] : null;
  if (!request) {
    accessStatus.textContent = "تعذر إنشاء طلب الموافقة.";
    accessStatus.dataset.error = "true";
    return;
  }

  if (!request.notification_sent) {
    accessStatus.textContent = "طلبك مسجّل وبانتظار موافقة المدير. تحقق من الحالة بعد قليل.";
    accessStatus.dataset.error = "false";
    return;
  }

  const approvalUrl = new URL(appRedirectUrl);
  approvalUrl.searchParams.set("approval_token", request.approval_token);
  const { error: emailError } = await supabaseClient.auth.signInWithOtp({
    email: request.admin_email,
    options: {
      emailRedirectTo: approvalUrl.toString(),
      shouldCreateUser: false,
    },
  });

  if (currentUser?.id !== userId) return;
  if (emailError) {
    console.error("Approval notification failed", emailError);
    accessStatus.textContent = "تم تسجيل طلبك، لكن تعذر إرسال تنبيه المدير. حاول مجددًا بعد 15 دقيقة.";
    accessStatus.dataset.error = "true";
    return;
  }

  accessStatus.textContent = "تم إرسال طلب الموافقة إلى المدير. سيظهر التقرير بعد موافقته.";
  accessStatus.dataset.error = "false";
}

async function loadUserAccess(userId) {
  workspace.hidden = true;
  accessPanel.hidden = true;
  approvalReviewPanel.hidden = true;
  const { data: membership, error } = await supabaseClient
    .from("site_report_members")
    .select("status, role")
    .eq("user_id", userId)
    .maybeSingle();

  if (currentUser?.id !== userId) return;
  if (error || !membership) {
    console.error("Membership check failed", error);
    accessTitle.textContent = "تعذر التحقق من الحساب";
    accessStatus.textContent = "لم نتمكن من قراءة صلاحية الدخول. حاول إعادة التحقق أو تواصل مع الإدارة.";
    accessStatus.dataset.error = "true";
    accessPanel.hidden = false;
    return;
  }

  if (approvalToken) {
    if (membership.role !== "admin" || membership.status !== "approved") {
      accessTitle.textContent = "رابط خاص بالمدير";
      accessStatus.textContent = "سجّل الدخول بحساب مدير التقرير لعرض طلب الموافقة.";
      accessStatus.dataset.error = "true";
      accessPanel.hidden = false;
      return;
    }

    const { data, error: inspectError } = await supabaseClient.rpc(
      "inspect_site_report_approval",
      { p_token: approvalToken }
    );
    if (currentUser?.id !== userId) return;
    const request = Array.isArray(data) ? data[0] : null;
    if (inspectError || !request) {
      approvalStatus.textContent = "رابط الموافقة غير صالح أو انتهت صلاحيته.";
      approvalStatus.dataset.error = "true";
      approvalApplicant.textContent = "";
    } else {
      approvalApplicant.textContent = `طلب دخول من: ${request.applicant_email}`;
      approvalStatus.textContent = "راجع الطلب ثم اختر الموافقة أو الرفض.";
      approvalStatus.dataset.error = "false";
    }
    approvalReviewPanel.hidden = false;
    return;
  }

  if (membership.status === "approved") {
    accessPanel.hidden = true;
    workspace.hidden = false;
    await readDraft();
    await syncCloudDraft();
    return;
  }

  accessPanel.hidden = false;
  if (membership.status === "pending") {
    await requestSiteReportApproval(userId);
  } else {
    accessTitle.textContent = "لم تتم الموافقة على الحساب";
    accessStatus.textContent = "تم رفض طلب الدخول. تواصل مع مدير التطبيق إذا كنت تعتقد أن هذا بالخطأ.";
    accessStatus.dataset.error = "true";
  }
}

async function handleAuthSession(session) {
  const nextUser = session?.user || null;
  const nextUserId = nextUser?.id || null;
  if (nextUserId === handledUserId) return;

  handledUserId = nextUserId;
  currentUser = nextUser;
  pendingCloudDraft = null;
  clearTimeout(cloudSaveTimer);
  resetReportState();

  if (!currentUser) {
    workspace.hidden = true;
    accountBar.hidden = true;
    accessPanel.hidden = true;
    approvalReviewPanel.hidden = true;
    authPanel.hidden = false;
    if (approvalToken) {
      authStatus.textContent = "سجّل الدخول بحساب المدير لفتح طلب الموافقة.";
      authStatus.dataset.error = "false";
    }
    return;
  }

  textDraftKey = `${legacyTextDraftKey}:${currentUser.id}`;
  try {
    if (!localStorage.getItem(textDraftKey)) {
      const legacyDraft = localStorage.getItem(legacyTextDraftKey);
      if (legacyDraft) {
        localStorage.setItem(textDraftKey, legacyDraft);
        localStorage.removeItem(legacyTextDraftKey);
      }
    }
  } catch {
    saveStatus.textContent = "تعذر تجهيز المسودة المحفوظة على هذا الجهاز.";
    saveStatus.dataset.error = "true";
  }

  accountEmail.textContent = currentUser.email || "";
  authPanel.hidden = true;
  accountBar.hidden = false;
  authStatus.textContent = "";
  authStatus.dataset.error = "false";
  await loadUserAccess(currentUser.id);
}

refreshAccessButton.addEventListener("click", async () => {
  if (currentUser) await loadUserAccess(currentUser.id);
});

async function resolveApproval(decision) {
  if (!approvalToken || !currentUser) return;

  approveRequestButton.disabled = true;
  rejectRequestButton.disabled = true;
  approvalStatus.textContent = "جارٍ حفظ القرار...";
  approvalStatus.dataset.error = "false";
  const { data, error } = await supabaseClient.rpc("resolve_site_report_approval", {
    p_token: approvalToken,
    p_decision: decision,
  });

  if (error) {
    console.error("Approval decision failed", error);
    approvalStatus.textContent = "تعذر حفظ القرار. تحقق من صلاحيات المدير أو صلاحية الرابط.";
    approvalStatus.dataset.error = "true";
    approveRequestButton.disabled = false;
    rejectRequestButton.disabled = false;
    return;
  }

  approvalStatus.textContent =
    data === "approved" ? "تمت الموافقة. أصبح بإمكان الموظف تسجيل الدخول." : "تم رفض الطلب.";
  approvalStatus.dataset.error = "false";
  approveRequestButton.disabled = true;
  rejectRequestButton.disabled = true;
  approvalToken = null;
  history.replaceState(null, "", window.location.pathname);
}

approveRequestButton.addEventListener("click", () => {
  void resolveApproval("approved");
});

rejectRequestButton.addEventListener("click", () => {
  void resolveApproval("rejected");
});

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!supabaseClient) {
    authStatus.textContent = "تعذر تحميل مكتبة الاتصال بسوبا بيز.";
    authStatus.dataset.error = "true";
    return;
  }

  authStatus.textContent = "جارٍ تسجيل الدخول...";
  authStatus.dataset.error = "false";
  signInButton.disabled = true;
  signUpButton.disabled = true;
  try {
    const { error } = await supabaseClient.auth.signInWithPassword({
      email: authEmail.value.trim(),
      password: authPassword.value,
    });
    if (error) throw error;
  } catch (error) {
    console.error("Sign in failed", error);
    authStatus.textContent = "تعذر تسجيل الدخول. تحقق من البريد الإلكتروني وكلمة المرور.";
    authStatus.dataset.error = "true";
  } finally {
    signInButton.disabled = false;
    signUpButton.disabled = false;
  }
});

signUpButton.addEventListener("click", async () => {
  if (!supabaseClient || !authForm.reportValidity()) return;

  authStatus.textContent = "جارٍ إنشاء الحساب...";
  authStatus.dataset.error = "false";
  signInButton.disabled = true;
  signUpButton.disabled = true;
  try {
    const { data, error } = await supabaseClient.auth.signUp({
      email: authEmail.value.trim(),
      password: authPassword.value,
      options: { emailRedirectTo: appRedirectUrl },
    });
    if (error) throw error;
    if (!data.session) {
      authStatus.textContent = "تم إنشاء الحساب. افتح رسالة التحقق في بريدك الإلكتروني ثم سجّل الدخول.";
    }
  } catch (error) {
    console.error("Sign up failed", error);
    authStatus.textContent = "تعذر إنشاء الحساب. تحقق من البيانات وحاول مرة أخرى.";
    authStatus.dataset.error = "true";
  } finally {
    signInButton.disabled = false;
    signUpButton.disabled = false;
  }
});

signOutButton.addEventListener("click", async () => {
  await flushCloudSave();
  await cloudSaveQueue;
  try {
    const { error } = await supabaseClient.auth.signOut();
    if (error) throw error;
  } catch (error) {
    console.error("Sign out failed", error);
    saveStatus.textContent = "تعذر تسجيل الخروج.";
    saveStatus.dataset.error = "true";
  }
});

if (supabaseClient) {
  supabaseClient.auth.onAuthStateChange((_event, session) => {
    setTimeout(() => {
      void handleAuthSession(session);
    }, 0);
  });
  supabaseClient.auth.getSession().then(({ data, error }) => {
    if (error) {
      authStatus.textContent = "تعذر التحقق من جلسة الدخول.";
      authStatus.dataset.error = "true";
      return;
    }
    void handleAuthSession(data.session);
  });
} else {
  authStatus.textContent = "تعذر الاتصال بسوبا بيز. تحقق من الاتصال بالإنترنت ثم أعد تحميل الصفحة.";
  authStatus.dataset.error = "true";
}

updatePreview();

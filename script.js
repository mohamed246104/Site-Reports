const form = document.querySelector("#reportForm");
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

const fieldIds = {
  reportDate: "previewDate",
  location: "previewLocation",
  preparedBy: "previewPreparedBy",
  contractorName: "previewContractorName",
  consultantName: "previewConsultantName",
  workStatus: "previewWorkStatus",
  progressPercent: "previewProgressPercent",
};

let photos = [];
let logoData = "assets/consultant-logo.jpg";
const consultantName = "الريف للاستشارات الهندسية ذ.م.م-ش.ش.و";
const preparedByName = "م.محمد الزعبي";

form.elements.reportDate.value = new Date().toISOString().slice(0, 10);
form.elements.preparedBy.value = preparedByName;

function readDraft() {
  const saved = localStorage.getItem("siteReportDraft");
  if (!saved) return;

  try {
    const draft = JSON.parse(saved);
    Object.entries(fieldIds).forEach(([fieldName]) => {
      if (draft[fieldName] !== undefined) {
        form.elements[fieldName].value = draft[fieldName];
      }
    });
    form.elements.consultantName.value = consultantName;
    form.elements.preparedBy.value = preparedByName;
    photos = draft.photos || [];
    logoData = draft.logoData || "assets/consultant-logo.jpg";
  } catch {
    localStorage.removeItem("siteReportDraft");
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
  document.querySelector("#previewWorkStatus").textContent =
    form.elements.workStatus.value || "—";
  document.querySelector("#previewProgressPercent").textContent =
    form.elements.progressPercent.value ? `${form.elements.progressPercent.value}%` : "—";

  const dateValue = form.elements.reportDate.value;
  document.querySelector("#previewDate").textContent = dateValue
    ? new Intl.DateTimeFormat("ar", { year: "numeric", month: "short", day: "numeric" }).format(
        new Date(`${dateValue}T12:00:00`)
      )
    : "";

  renderPhotoEditor();
  renderPhotoPreview();
  previewLogo.src = logoData;
  previewLogo.hidden = !logoData;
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
      '<p class="empty-preview">ستظهر الصور والملاحظات هنا بعد إضافتها.</p>';
    return;
  }

  photos.forEach((photo, index) => {
    const card = document.createElement("div");
    card.className = "preview-photo";
    card.innerHTML = `
      <img src="${photo.data}" alt="صورة الموقع ${index + 1}" />
      <p>${photo.note ? escapeHtml(photo.note) : `ملاحظة للصورة ${index + 1}`}</p>
    `;
    previewPhotos.appendChild(card);
  });
}

function escapeHtml(value) {
  const element = document.createElement("div");
  element.textContent = value;
  return element.innerHTML;
}

function saveDraft(showStatus = false) {
  const draft = Object.fromEntries(new FormData(form));
  draft.photos = photos;
  draft.logoData = logoData;
  try {
    localStorage.setItem("siteReportDraft", JSON.stringify(draft));
    if (showStatus) {
      saveStatus.textContent = "تم حفظ المسودة على هذا الجهاز.";
    }
  } catch {
    saveStatus.textContent = "تمت إضافة الصور للمعاينة، لكن المسودة كبيرة جدًا للحفظ على هذا الجهاز.";
  }
}

function resizeImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        const maxSize = 1600;
        const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);
        const context = canvas.getContext("2d");
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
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
    document.querySelector("#previewWorkStatus").textContent =
      form.elements.workStatus.value || "—";
    document.querySelector("#previewProgressPercent").textContent =
      form.elements.progressPercent.value ? `${form.elements.progressPercent.value}%` : "—";

    const dateValue = form.elements.reportDate.value;
    document.querySelector("#previewDate").textContent = dateValue
      ? new Intl.DateTimeFormat("ar", { year: "numeric", month: "short", day: "numeric" }).format(
          new Date(`${dateValue}T12:00:00`)
        )
      : "";
  }
  saveStatus.textContent = "";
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

clearButton.addEventListener("click", () => {
  form.reset();
  form.elements.reportDate.value = new Date().toISOString().slice(0, 10);
  photos = [];
  logoData = "assets/consultant-logo.jpg";
  localStorage.removeItem("siteReportDraft");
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

readDraft();
updatePreview();

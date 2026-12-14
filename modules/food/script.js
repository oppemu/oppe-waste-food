function formatThaiDayMonthYearBE(dateString) {
    if (!dateString) return "";
    const parts = dateString.split("-");
    const dateObj = parts.length === 3
        ? new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
        : new Date(dateString);
    if (Number.isNaN(dateObj.getTime())) return "";
    const months = [
        "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
        "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"
    ];
    return `${dateObj.getDate()} ${months[dateObj.getMonth()]} พ.ศ. ${dateObj.getFullYear() + 543}`;
}

async function compressImageToUnder1MB(file, maxBytes = 1024 * 1024) {
    const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });

    const img = await new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = reject;
        image.src = dataUrl;
    });

    const maxDim = 1600;
    let scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    let quality = 0.82;
    let blob = null;

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");

    for (let i = 0; i < 8; i++) {
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
        if (blob && blob.size <= maxBytes) break;

        if (quality > 0.35) {
            quality -= 0.1;
        } else {
            scale *= 0.8;
        }
    }

    const base64 = await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result).split(",")[1]);
        r.onerror = reject;
        r.readAsDataURL(blob);
    });

    return {
        fileName: file.name.replace(/\.[^.]+$/, "") + ".jpg",
        mimeType: "image/jpeg",
        base64,
        sizeKB: Math.round((blob ? blob.size : 0) / 1024)
    };
}

document.addEventListener("DOMContentLoaded", () => {
    const staffList = (typeof CONFIG !== "undefined" && Array.isArray(CONFIG.STAFF_LIST))
        ? CONFIG.STAFF_LIST
        : [];
    const locations = (typeof CONFIG !== "undefined" && Array.isArray(CONFIG.LOCATIONS))
        ? CONFIG.LOCATIONS
        : [];
    const maxImageBytes = (typeof CONFIG !== "undefined" && CONFIG.MAX_IMAGE_BYTES)
        ? CONFIG.MAX_IMAGE_BYTES
        : 1024 * 1024;

    const dateInput = document.getElementById("date");
    dateInput.valueAsDate = new Date();

    const form = document.getElementById("foodWasteForm");
    const submitBtn = document.getElementById("submitBtn");
    const successPopup = document.getElementById("successPopup");

    const recorderInput = document.getElementById("recorder");
    const recorderDropdown = document.getElementById("recorderDropdown");

    const coworkerSummaryInput = document.getElementById("coworkerSummaryInput");
    const coworkerPopup = document.getElementById("coworkerPopup");
    const coworkerSearchInput = document.getElementById("coworkerSearchInput");
    const coworkerCheckboxList = document.getElementById("coworkerCheckboxList");
    const clearCoworkerBtn = document.getElementById("clearCoworkerBtn");
    const confirmCoworkerBtn = document.getElementById("confirmCoworkerBtn");
    const coworkerChips = document.getElementById("coworkerChips");

    const locationsContainer = document.getElementById("locationsContainer");
    const totalCansInput = document.getElementById("totalCans");
    const totalWeightInput = document.getElementById("totalWeight");
    const problemNoteInput = document.getElementById("problemNote");

    const receiptImageInput = document.getElementById("receiptImage");
    const fileNameDisplay = document.getElementById("fileNameDisplay");
    const imageStatusEl = document.getElementById("imageStatus");

    let compressedPhoto = null;
    let submitDelayTimer = null;
    let selectedCoworkers = [];
    let draftCoworkers = [];

    function renderLocationCards() {
        locationsContainer.innerHTML = "";
        const cardEntries = [];

        locations.forEach((locName, idx) => {
            const wrapper = document.createElement("div");
            wrapper.className = "location-item";

            const headerBtn = document.createElement("button");
            headerBtn.type = "button";
            headerBtn.className = "location-header";

            const titleSpan = document.createElement("span");
            titleSpan.textContent = locName;

            const rightGroup = document.createElement("span");
            rightGroup.style.display = "flex";
            rightGroup.style.alignItems = "center";
            rightGroup.style.gap = "8px";

            const summarySpan = document.createElement("span");
            summarySpan.className = "location-summary";
            summarySpan.id = `locSummary_${idx}`;

            const arrowSpan = document.createElement("span");
            arrowSpan.textContent = "▾";

            rightGroup.appendChild(summarySpan);
            rightGroup.appendChild(arrowSpan);
            headerBtn.appendChild(titleSpan);
            headerBtn.appendChild(rightGroup);

            const bodyDiv = document.createElement("div");
            bodyDiv.className = "location-body hidden";
            bodyDiv.innerHTML = `
                <div class="grid-2">
                    <div class="form-group">
                        <label for="locCans_${idx}">จำนวนถัง</label>
                        <input type="number" id="locCans_${idx}" class="loc-cans" data-loc="${locName}" min="0" step="1" placeholder="0" inputmode="numeric">
                    </div>
                    <div class="form-group">
                        <label for="locWeight_${idx}">น้ำหนัก (กก.)</label>
                        <input type="number" id="locWeight_${idx}" class="loc-weight" data-loc="${locName}" min="0" step="0.01" placeholder="0.00" inputmode="decimal">
                    </div>
                </div>
            `;

            cardEntries.push({ bodyDiv, arrowSpan });

            headerBtn.addEventListener("click", () => {
                const willOpen = bodyDiv.classList.contains("hidden");
                cardEntries.forEach((entry) => {
                    entry.bodyDiv.classList.add("hidden");
                    entry.arrowSpan.textContent = "▾";
                });
                if (willOpen) {
                    bodyDiv.classList.remove("hidden");
                    arrowSpan.textContent = "▴";
                }
            });

            wrapper.appendChild(headerBtn);
            wrapper.appendChild(bodyDiv);
            locationsContainer.appendChild(wrapper);
        });

        locationsContainer.querySelectorAll(".loc-cans, .loc-weight").forEach((inp) => {
            inp.addEventListener("input", recalculateFromLocations);
        });
    }

    function recalculateFromLocations() {
        let sumCans = 0;
        let sumWeight = 0;

        locations.forEach((_, idx) => {
            const cVal = parseFloat(document.getElementById(`locCans_${idx}`)?.value) || 0;
            const wVal = parseFloat(document.getElementById(`locWeight_${idx}`)?.value) || 0;
            const summaryEl = document.getElementById(`locSummary_${idx}`);

            sumCans += cVal;
            sumWeight += wVal;

            if (summaryEl) {
                if (cVal > 0 || wVal > 0) {
                    summaryEl.textContent = `${cVal} ถัง · ${wVal.toFixed(2)} กก.`;
                } else {
                    summaryEl.textContent = "";
                }
            }
        });

        totalCansInput.value = sumCans > 0 ? String(sumCans) : "";
        totalWeightInput.value = sumWeight > 0 ? sumWeight.toFixed(2) : "";
    }

    function collectLocationSummary() {
        const activeLocs = [];
        let totalCans = parseFloat(totalCansInput.value) || 0;
        let totalWeight = parseFloat(totalWeightInput.value) || 0;

        locations.forEach((locName, idx) => {
            const cVal = parseFloat(document.getElementById(`locCans_${idx}`)?.value) || 0;
            const wVal = parseFloat(document.getElementById(`locWeight_${idx}`)?.value) || 0;
            if (cVal > 0 || wVal > 0) {
                activeLocs.push(`${locName} (${cVal} ถัง, ${wVal.toFixed(2)} กก.)`);
            }
        });

        return {
            locationText: activeLocs.join(" | "),
            totalCans,
            totalWeight
        };
    }

    function renderRecorderMatches(queryText) {
        const q = (queryText || "").trim();
        const matches = q
            ? staffList.filter((name) => {
                const withoutPrefix = name.replace(/^(นาย|นางสาว|นาง)/, "");
                return name.startsWith(q) || withoutPrefix.startsWith(q);
            })
            : staffList;

        recorderDropdown.innerHTML = "";
        if (!matches.length) {
            recorderDropdown.classList.add("hidden");
            return;
        }

        matches.forEach((name) => {
            const item = document.createElement("div");
            item.className = "autocomplete-item";
            item.textContent = name;
            item.addEventListener("mousedown", (e) => {
                e.preventDefault();
                recorderInput.value = name;
                recorderDropdown.classList.add("hidden");
            });
            recorderDropdown.appendChild(item);
        });
        recorderDropdown.classList.remove("hidden");
    }

    recorderInput.addEventListener("focus", () => renderRecorderMatches(recorderInput.value));
    recorderInput.addEventListener("input", function () {
        renderRecorderMatches(this.value);
    });

    document.addEventListener("click", (e) => {
        if (!recorderInput.contains(e.target) && !recorderDropdown.contains(e.target)) {
            recorderDropdown.classList.add("hidden");
        }
    });

    function syncCoworkerDisplay() {
        coworkerSummaryInput.value = selectedCoworkers.length
            ? `เลือกแล้ว ${selectedCoworkers.length} คน`
            : "";
        coworkerChips.innerHTML = "";

        selectedCoworkers.forEach((name, index) => {
            const chip = document.createElement("span");
            chip.className = "name-chip";

            const textNode = document.createElement("span");
            textNode.textContent = name;

            const removeBtn = document.createElement("button");
            removeBtn.type = "button";
            removeBtn.className = "chip-remove-btn";
            removeBtn.setAttribute("aria-label", `ลบ ${name}`);
            removeBtn.textContent = "×";
            removeBtn.addEventListener("click", () => {
                selectedCoworkers.splice(index, 1);
                syncCoworkerDisplay();
            });

            chip.appendChild(textNode);
            chip.appendChild(removeBtn);
            coworkerChips.appendChild(chip);
        });
    }

    function renderCoworkerCheckboxList(filterText = "") {
        const q = (filterText || "").trim();
        const filtered = q
            ? staffList.filter((name) => {
                const withoutPrefix = name.replace(/^(นาย|นางสาว|นาง)/, "");
                return name.startsWith(q) || withoutPrefix.startsWith(q) || name.includes(q);
            })
            : staffList;

        coworkerCheckboxList.innerHTML = "";
        if (!filtered.length) {
            coworkerCheckboxList.innerHTML = `<div style="padding: 12px; text-align: center; color: #555;">ไม่พบรายชื่อ</div>`;
            return;
        }

        filtered.forEach((name) => {
            const label = document.createElement("label");
            label.className = "coworker-option-card";

            const cb = document.createElement("input");
            cb.type = "checkbox";
            cb.value = name;
            cb.checked = draftCoworkers.includes(name);

            cb.addEventListener("change", () => {
                if (cb.checked) {
                    if (!draftCoworkers.includes(name)) draftCoworkers.push(name);
                } else {
                    draftCoworkers = draftCoworkers.filter((item) => item !== name);
                }
            });

            const span = document.createElement("span");
            span.textContent = name;

            label.appendChild(cb);
            label.appendChild(span);
            coworkerCheckboxList.appendChild(label);
        });
    }

    coworkerSummaryInput.addEventListener("click", () => {
        draftCoworkers = [...selectedCoworkers];
        coworkerSearchInput.value = "";
        renderCoworkerCheckboxList("");
        coworkerPopup.classList.remove("hidden");
        setTimeout(() => coworkerSearchInput.focus(), 50);
    });

    coworkerSearchInput.addEventListener("input", function () {
        renderCoworkerCheckboxList(this.value);
    });

    clearCoworkerBtn.addEventListener("click", () => {
        draftCoworkers = [];
        renderCoworkerCheckboxList(coworkerSearchInput.value);
    });

    confirmCoworkerBtn.addEventListener("click", () => {
        selectedCoworkers = [...draftCoworkers];
        syncCoworkerDisplay();
        coworkerPopup.classList.add("hidden");
    });

    coworkerPopup.addEventListener("click", (e) => {
        if (e.target === coworkerPopup) {
            coworkerPopup.classList.add("hidden");
        }
    });

    receiptImageInput.addEventListener("change", async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) {
            compressedPhoto = null;
            fileNameDisplay.textContent = "ไม่ได้เลือกไฟล์ใด";
            imageStatusEl.textContent = "";
            return;
        }
        fileNameDisplay.textContent = file.name;
        imageStatusEl.textContent = "กำลังเตรียมรูปภาพ...";
        compressedPhoto = await compressImageToUnder1MB(file, maxImageBytes);
        imageStatusEl.textContent = `แนบแล้ว: ${compressedPhoto.fileName} (${compressedPhoto.sizeKB} KB)`;
    });

    renderLocationCards();

    const cachedRecorder = localStorage.getItem("cached_food_waste_recorder");
    recorderInput.value = cachedRecorder || (staffList[0] || "");

    form.addEventListener("submit", (e) => {
        e.preventDefault();
        if (submitBtn.disabled) return;

        submitBtn.disabled = true;
        submitBtn.textContent = "กำลังส่ง...";

        const recorderVal = recorderInput.value.trim();
        if (recorderVal) {
            localStorage.setItem("cached_food_waste_recorder", recorderVal);
        }

        const summary = collectLocationSummary();
        const now = new Date();
        const timeStr = now.toLocaleTimeString("th-TH", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
            timeZone: "Asia/Bangkok"
        });

        const payload = new URLSearchParams();
        payload.append("date", formatThaiDayMonthYearBE(dateInput.value) || formatThaiDayMonthYearBE(now.toISOString().slice(0, 10)));
        payload.append("collectTime", timeStr);
        payload.append("recorder", recorderVal);
        payload.append("coworkers", selectedCoworkers.join(", "));
        payload.append("location", summary.locationText);
        payload.append("totalCans", String(summary.totalCans));
        payload.append("totalWeight", String(summary.totalWeight));
        payload.append("problemNote", problemNoteInput.value.trim());

        if (compressedPhoto && compressedPhoto.base64) {
            payload.append("imageName", compressedPhoto.fileName);
            payload.append("mimeType", compressedPhoto.mimeType);
            payload.append("imageBase64", compressedPhoto.base64);
        }

        if (typeof CONFIG !== "undefined" && CONFIG.WEB_APP_URL && CONFIG.WEB_APP_URL !== "ใส่_URL_ของ_APPS_SCRIPT_เก็บเศษอาหาร_ที่นี่") {
            fetch(CONFIG.WEB_APP_URL, {
                method: "POST",
                body: payload,
                mode: "no-cors"
            }).catch((err) => console.error("Background send error:", err));
        }

        if (submitDelayTimer) clearTimeout(submitDelayTimer);
        submitDelayTimer = setTimeout(() => {
            submitBtn.textContent = "บันทึกแล้ว";
            successPopup.classList.remove("hidden");
        }, 3000);
    });

    successPopup.addEventListener("click", function (e) {
        if (e.target === successPopup || e.target.closest(".popup-content")) {
            successPopup.classList.add("hidden");
            form.reset();

            compressedPhoto = null;
            fileNameDisplay.textContent = "ไม่ได้เลือกไฟล์ใด";
            imageStatusEl.textContent = "";
            selectedCoworkers = [];
            draftCoworkers = [];
            syncCoworkerDisplay();
            renderLocationCards();

            recorderDropdown.classList.add("hidden");
            coworkerPopup.classList.add("hidden");
            dateInput.valueAsDate = new Date();

            const savedName = localStorage.getItem("cached_food_waste_recorder");
            recorderInput.value = savedName || (staffList[0] || "");

            submitBtn.disabled = false;
            submitBtn.textContent = "บันทึกข้อมูล";
            window.scrollTo({ top: 0, behavior: "smooth" });
        }
    });
});
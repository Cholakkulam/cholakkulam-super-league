
"use strict";

/* CSL ADMIN — SEASON MANAGEMENT */

function seasonField(name, label, value = "", type = "text", required = false) {
    return `
        <div class="form-group">
            <label for="sf_${name}">
                ${esc(label)}
                ${required ? "*" : ""}
            </label>
            <input
                id="sf_${name}"
                name="${name}"
                type="${type}"
                value="${esc(value ?? "")}"
                ${required ? "required" : ""}
                ${type === "number" ? 'min="1" step="1"' : ""}
            >
        </div>
    `;
}

function seasonDropdown(name, label, values, selected) {
    return `
        <div class="form-group">
            <label for="sf_${name}">
                ${esc(label)}
            </label>
            <select id="sf_${name}" name="${name}" required>
                ${values.map(value => `
                    <option value="${esc(value)}"
                        ${value === selected ? "selected" : ""}>
                        ${esc(value)}
                    </option>
                `).join("")}
            </select>
        </div>
    `;
}


/* IMAGE HELPERS */

function seasonSafeImage(url) {
    try {
        const parsed = new URL(url);
        return parsed.protocol === "https:"
            ? parsed.href : "";
    } catch {
        return "";
    }
}

function validateSeasonLogo(file) {

    if (!file) return;

    const allowed = [
        "image/jpeg",
        "image/png",
        "image/webp"
    ];

    if (!allowed.includes(file.type)) {
        throw new Error(
            "Only JPG, PNG and WEBP images are allowed."
        );
    }

    if (file.size > 2097152) {
        throw new Error(
            "Image size must be below 2 MB."
        );
    }

    if (!file.size) {
        throw new Error("The selected file is empty.");
    }
}

async function uploadSeasonLogo(file) {

    requireAdmin();

    validateSeasonLogo(file);

    const extensions = {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp"
    };

    const path =
        `seasons/${crypto.randomUUID()}.${extensions[file.type]}`;

    const { error } = await DB.storage
        .from("csl-images")
        .upload(path, file, {
            contentType: file.type,
            cacheControl: "3600",
            upsert: false
        });

    if (error) throw error;

    const { data } = DB.storage
        .from("csl-images")
        .getPublicUrl(path);

    return {
        path,
        url: data.publicUrl
    };
}


/* DATE HELPERS — IST */

function seasonLocalTime(value) {

    if (!value) return "";

    const d = new Date(value);

    if (Number.isNaN(d.getTime())) return "";

    return new Date(
        d.getTime() + 330 * 60000
    ).toISOString().slice(0, 16);
}

function seasonISOTime(value) {

    if (!value) return null;

    return new Date(
        value + ":00+05:30"
    ).toISOString();
}

function seasonDisplayDate(value) {

    if (!value) return "Not set";

    return new Date(value).toLocaleDateString(
        "en-IN",
        {
            timeZone: "Asia/Kolkata",
            day: "numeric",
            month: "short",
            year: "numeric"
        }
    );
}


/* MANAGE SEASONS */

async function manageSeasons() {

    requireAdmin();

    const version = adminState.authVersion;

    const rows = await getRecords("seasons", {
        order: "season_number",
        ascending: false
    });

    if (
        version !== adminState.authVersion ||
        !adminState.authorized ||
        adminState.currentModule !== "seasons"
    ) return;

    $("moduleActions").innerHTML = `
        <button id="addSeasonButton"
                class="primary-button"
                type="button">
            ${icon("plus")}
            Add Season
        </button>
    `;

    $("addSeasonButton").onclick =
        () => openSeasonForm();

    $("moduleFilters").innerHTML = `
        <input id="seasonSearch"
               type="search"
               placeholder="Search seasons..."
               aria-label="Search seasons">
    `;

    if (!rows.length) {

        $("moduleContent").innerHTML = `
            <div class="empty-state">
                ${icon("calendar-days")}
                <h3>No Seasons Available</h3>
                <p>Click Add Season to get started.</p>
            </div>
        `;

        refreshIcons();
        return;
    }

    $("moduleContent").innerHTML = `
        <div class="record-grid">

            ${rows.map(s => `

                <div class="record-card"
                     data-season-search="${esc(
                         `${s.season_name} ${s.year ?? ""}`
                         .toLowerCase()
                     )}">

                    <div style="
                        display:flex;
                        align-items:center;
                        gap:15px;
                        margin-bottom:15px;
                    ">

                        ${seasonSafeImage(s.logo_url)
                            ? `<img
                                src="${esc(seasonSafeImage(s.logo_url))}"
                                alt="Season logo"
                                style="
                                    width:65px;
                                    height:65px;
                                    object-fit:contain;
                                    border-radius:10px;
                                "
                            >`
                            : `<div class="team-logo">
                                ${icon("trophy")}
                               </div>`
                        }

                        <div>
                            <h3>${esc(s.season_name)}</h3>
                            <p>${esc(s.year ?? "—")}</p>
                        </div>

                    </div>

                    <p>Season Number:
                        ${esc(s.season_number)}
                    </p>

                    <p>Status:
                        <span class="admin-status">
                            ${esc(s.status)}
                        </span>
                    </p>

                    <p>Venue:
                        ${esc(s.venue || "Not set")}
                    </p>

                    <p>Start Date:
                        ${esc(seasonDisplayDate(s.start_date))}
                    </p>

                    <p>End Date:
                        ${esc(seasonDisplayDate(s.end_date))}
                    </p>

                    <p>Registration:
                        <span class="admin-status
                            ${s.registration_open
                                ? "active" : "inactive"}">
                            ${s.registration_open
                                ? "Enabled" : "Disabled"}
                        </span>
                    </p>

                    <p>Points Table:
                        ${esc(s.points_table_mode)}
                    </p>

                    <p>Player Statistics:
                        ${esc(s.player_stats_mode)}
                    </p>

                    <div class="record-actions">

                        <button
                            class="action-button"
                            data-edit-season="${esc(s.id)}"
                            type="button">
                            ${icon("pencil")}
                            Edit
                        </button>

                        <button
                            class="${s.registration_open
                                ? "danger-button"
                                : "success-button"}"
                            data-toggle-season="${esc(s.id)}"
                            type="button">

                            ${icon(s.registration_open
                                ? "lock" : "unlock")}

                            ${s.registration_open
                                ? "Close Registration"
                                : "Open Registration"}

                        </button>

                    </div>

                </div>

            `).join("")}

        </div>
    `;

    $("seasonSearch").oninput = event => {

        const search = event.target.value
            .trim().toLowerCase();

        document
            .querySelectorAll("[data-season-search]")
            .forEach(card => {
                card.hidden =
                    !card.dataset.seasonSearch.includes(search);
            });
    };

    document
        .querySelectorAll("[data-edit-season]")
        .forEach(button => {

            button.onclick = () => {

                const season = rows.find(s =>
                    String(s.id) === button.dataset.editSeason
                );

                if (season) openSeasonForm(season);
            };
        });

    document
        .querySelectorAll("[data-toggle-season]")
        .forEach(button => {

            button.onclick = async () => {

                const season = rows.find(s =>
                    String(s.id) === button.dataset.toggleSeason
                );

                if (season) {
                    await toggleSeasonRegistration(
                        season,
                        button
                    );
                }
            };
        });

    refreshIcons();
}


/* ADD / EDIT SEASON */

function openSeasonForm(season = null) {

    requireAdmin();

    const version = adminState.authVersion;

    const s = season || {};

    const existingLogo = seasonSafeImage(s.logo_url);

    $("dialogTitle").textContent =
        season ? "Edit Season" : "Add Season";

    $("dialogError").hidden = true;

    $("dialogContent").innerHTML = `

        <h3 class="form-section-title">
            Season Logo
        </h3>

        <div class="upload-area">

            <img
                id="seasonLogoPreview"
                alt="Season logo preview"
                class="upload-preview"
                ${existingLogo
                    ? `src="${esc(existingLogo)}"`
                    : "hidden"}
                style="
                    width:130px;
                    height:130px;
                    object-fit:contain;
                    margin:0 auto 15px;
                "
            >

            <div id="seasonLogoPlaceholder"
                 ${existingLogo ? "hidden" : ""}>
                ${icon("image-plus")}
            </div>

            <h3>Upload Season Logo</h3>

            <p>JPG, PNG or WEBP — Maximum 2 MB</p>

            <input
                id="seasonLogoFile"
                name="logo_file"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                aria-label="Upload season logo"
            >

            <p id="seasonLogoFileName"
               style="margin-top:10px">
                ${existingLogo
                    ? "Current logo"
                    : "No file selected"}
            </p>

            ${existingLogo ? `
                <label style="
                    display:flex;
                    align-items:center;
                    justify-content:center;
                    gap:8px;
                    margin-top:15px;
                ">
                    <input
                        id="removeSeasonLogo"
                        name="remove_logo"
                        type="checkbox"
                    >
                    Remove current logo
                </label>
            ` : ""}

        </div>

        <h3 class="form-section-title">
            Basic Information
        </h3>

        <div class="form-row">

            ${seasonField(
                "season_number",
                "Season Number",
                s.season_number,
                "number",
                true
            )}

            ${seasonField(
                "year",
                "Year",
                s.year,
                "number",
                true
            )}

        </div>

        ${seasonField(
            "season_name",
            "Season Name",
            s.season_name,
            "text",
            true
        )}

        ${seasonField(
            "venue",
            "Venue",
            s.venue
        )}

        <div class="form-group">

            <label for="sf_description">
                Description
            </label>

            <textarea
                id="sf_description"
                name="description"
                placeholder="Enter season details..."
            >${esc(s.description || "")}</textarea>

        </div>

        ${seasonDropdown(
            "status",
            "Season Status",
            ["Upcoming", "Ongoing", "Completed", "Cancelled"],
            s.status || "Upcoming"
        )}

        <h3 class="form-section-title">
            Tournament Schedule
        </h3>

        <div class="form-row">

            ${seasonField(
                "start_date",
                "Start Date",
                s.start_date,
                "date"
            )}

            ${seasonField(
                "end_date",
                "End Date",
                s.end_date,
                "date"
            )}

        </div>

        <h3 class="form-section-title">
            Registration Settings
        </h3>

        <div class="form-group">

            <label class="checkbox-label">

                <input
                    type="checkbox"
                    name="registration_open"
                    ${s.registration_open ? "checked" : ""}
                >

                Enable Player Registration

            </label>

        </div>

        <div class="form-row">

            ${seasonField(
                "registration_start",
                "Registration Start (IST)",
                seasonLocalTime(s.registration_start),
                "datetime-local"
            )}

            ${seasonField(
                "registration_end",
                "Registration End (IST)",
                seasonLocalTime(s.registration_end),
                "datetime-local"
            )}

        </div>

        <h3 class="form-section-title">
            Calculation Settings
        </h3>

        ${seasonDropdown(
            "points_table_mode",
            "Points Table Mode",
            ["Automatic", "Manual"],
            s.points_table_mode || "Automatic"
        )}

        ${seasonDropdown(
            "player_stats_mode",
            "Player Statistics Mode",
            ["Automatic", "Manual"],
            s.player_stats_mode || "Automatic"
        )}

        <div class="admin-info">

            <strong>Automatic:</strong>
            Calculate from match results and events.

            <br><br>

            <strong>Manual:</strong>
            Enter historical records manually.

        </div>
    `;

    const fileInput = $("seasonLogoFile");
    const preview = $("seasonLogoPreview");
    const placeholder = $("seasonLogoPlaceholder");
    const removeInput = $("removeSeasonLogo");

    let previewURL = null;

    function clearPreviewURL() {

        if (previewURL) {
            URL.revokeObjectURL(previewURL);
            previewURL = null;
        }
    }

    function resetPreview() {

        clearPreviewURL();

        const showExisting =
            existingLogo && !removeInput?.checked;

        if (showExisting) {

            preview.src = existingLogo;
            preview.hidden = false;
            placeholder.hidden = true;

            $("seasonLogoFileName").textContent =
                "Current logo";

        } else {

            preview.removeAttribute("src");
            preview.hidden = true;
            placeholder.hidden = false;

            $("seasonLogoFileName").textContent =
                "No file selected";
        }
    }

    fileInput.onchange = () => {

        const file = fileInput.files[0];

        $("dialogError").hidden = true;

        try {

            if (!file) {
                resetPreview();
                return;
            }

            validateSeasonLogo(file);

            clearPreviewURL();

            if (removeInput) {
                removeInput.checked = false;
            }

            previewURL = URL.createObjectURL(file);

            preview.src = previewURL;
            preview.hidden = false;
            placeholder.hidden = true;

            $("seasonLogoFileName").textContent =
                file.name;

        } catch (error) {

            fileInput.value = "";

            resetPreview();

            $("dialogError").textContent =
                error.message;

            $("dialogError").hidden = false;
        }
    };

    if (removeInput) {

        removeInput.onchange = () => {

            fileInput.value = "";

            resetPreview();
        };
    }

    $("adminDialog").addEventListener(
        "close",
        clearPreviewURL,
        { once: true }
    );

    $("sf_season_number").oninput = event => {

        if (!season) {

            $("sf_season_name").value =
                event.target.value
                    ? `Season ${event.target.value}`
                    : "";
        }
    };

    $("saveRecordButton").disabled = false;

    $("recordForm").onsubmit = async event => {

        event.preventDefault();

        if (
            version !== adminState.authVersion ||
            !adminState.authorized
        ) return;

        await saveSeason(season, version);
    };

    $("adminDialog").showModal();

    refreshIcons();
}


/* SAVE SEASON */

async function saveSeason(season, version) {

    requireAdmin();

    const form = new FormData($("recordForm"));

    const value = name =>
        String(form.get(name) ?? "").trim();

    const nullable = name =>
        value(name) || null;

    const file = $("seasonLogoFile").files[0];

    const errorBox = $("dialogError");

    let uploadedLogo = null;
    let saved = false;

    errorBox.hidden = true;

    $("saveRecordButton").disabled = true;
    $("dialogClose").disabled = true;
    $("dialogCancel").disabled = true;

    const dialog = $("adminDialog");

    const preventClose = event =>
        event.preventDefault();

    dialog.addEventListener("cancel", preventClose);

    $("saveRecordButton").innerHTML =
        `${icon("loader-circle")} Saving...`;

    refreshIcons();

    try {

        const payload = {

            season_number:
                Number(value("season_number")),

            season_name:
                value("season_name"),

            year:
                Number(value("year")),

            venue:
                nullable("venue"),

            logo_url:
                form.has("remove_logo")
                    ? null
                    : season?.logo_url || null,

            description:
                nullable("description"),

            status:
                value("status"),

            start_date:
                nullable("start_date"),

            end_date:
                nullable("end_date"),

            registration_open:
                form.has("registration_open"),

            registration_start:
                seasonISOTime(value("registration_start")),

            registration_end:
                seasonISOTime(value("registration_end")),

            points_table_mode:
                value("points_table_mode"),

            player_stats_mode:
                value("player_stats_mode")
        };

        if (
            !Number.isInteger(payload.season_number) ||
            payload.season_number < 1
        ) {
            throw new Error("Enter a valid season number.");
        }

        if (
            !Number.isInteger(payload.year) ||
            payload.year < 1900 ||
            payload.year > 2200
        ) {
            throw new Error("Enter a valid year.");
        }

        if (!payload.season_name) {
            throw new Error("Season name is required.");
        }

        if (
            payload.start_date &&
            payload.end_date &&
            payload.end_date < payload.start_date
        ) {
            throw new Error(
                "End date cannot be before start date."
            );
        }

        if (
            payload.registration_start &&
            payload.registration_end &&
            payload.registration_end <
                payload.registration_start
        ) {
            throw new Error(
                "Invalid registration date range."
            );
        }

        if (
            payload.registration_open &&
            !["Upcoming", "Ongoing"].includes(payload.status)
        ) {
            throw new Error(
                "Registration cannot be enabled for this season."
            );
        }

        if (file) validateSeasonLogo(file);

        if (!(await verifyAdmin())) {
            throw new Error(
                "Administrator permission required."
            );
        }

        if (
            version !== adminState.authVersion ||
            !adminState.authorized
        ) return;

        /* UPLOAD LOGO */

        if (file) {

            $("saveRecordButton").innerHTML =
                `${icon("upload")} Uploading Logo...`;

            refreshIcons();

            uploadedLogo = await uploadSeasonLogo(file);

            payload.logo_url = uploadedLogo.url;
        }

        if (
            version !== adminState.authVersion ||
            !adminState.authorized
        ) {
            throw new Error("Session expired.");
        }

        /* SAVE DATABASE RECORD */

        $("saveRecordButton").innerHTML =
            `${icon("save")} Saving Season...`;

        refreshIcons();

        const request = season
            ? DB.from("seasons")
                .update(payload)
                .eq("id", season.id)
            : DB.from("seasons")
                .insert(payload);

        const { error } = await request
            .select("id")
            .single();

        if (error) {

            if (error.code === "23505") {
                throw new Error(
                    "This season number already exists."
                );
            }

            throw error;
        }

        saved = true;

        if (
            version !== adminState.authVersion ||
            !adminState.authorized
        ) return;

        closeDialog();

        toast(
            season
                ? "Season updated successfully."
                : "Season added successfully."
        );

        try {

            await loadAdminSeasons();

            if (
                version === adminState.authVersion &&
                adminState.authorized &&
                adminState.currentModule === "seasons"
            ) {
                await openModule("seasons");
            }

        } catch (refreshError) {

            console.error(refreshError);

            toast("Season saved. Please refresh the page.");
        }

    } catch (error) {

        // Keep uploaded images if the save result is
        // uncertain, to avoid broken database image links.

        if (uploadedLogo && !saved) {
            console.warn(
                "Check unused uploaded image:",
                uploadedLogo.path
            );
        }

        if (
            version === adminState.authVersion &&
            adminState.authorized
        ) {

            errorBox.textContent = error.message;
            errorBox.hidden = false;
        }

    } finally {

        dialog.removeEventListener(
            "cancel",
            preventClose
        );

        $("saveRecordButton").disabled = false;
        $("dialogClose").disabled = false;
        $("dialogCancel").disabled = false;

        $("saveRecordButton").innerHTML =
            `${icon("save")} Save Changes`;

        refreshIcons();
    }
}


/* REGISTRATION OPEN / CLOSE */

async function toggleSeasonRegistration(season, button) {

    requireAdmin();

    const version = adminState.authVersion;

    const next = !season.registration_open;

    if (
        next &&
        !["Upcoming", "Ongoing"].includes(season.status)
    ) {
        toast("Registration is unavailable for this season.");
        return;
    }

    if (!confirm(
        `${next ? "Open" : "Close"} registration for ${season.season_name}?`
    )) return;

    button.disabled = true;

    try {

        if (!(await verifyAdmin())) {
            throw new Error(
                "Administrator permission required."
            );
        }

        if (
            version !== adminState.authVersion ||
            !adminState.authorized
        ) return;

        const { error } = await DB
            .from("seasons")
            .update({
                registration_open: next
            })
            .eq("id", season.id)
            .eq("registration_open", season.registration_open)
            .select("id")
            .single();

        if (error) throw error;

        if (
            version !== adminState.authVersion ||
            !adminState.authorized
        ) return;

        toast(
            next
                ? "Registration enabled."
                : "Registration closed."
        );

        await loadAdminSeasons();

        if (
            version === adminState.authVersion &&
            adminState.currentModule === "seasons"
        ) {
            await openModule("seasons");
        }

    } catch (error) {

        if (version === adminState.authVersion) {
            toast(error.message);
        }

    } finally {

        button.disabled = false;
    }
}


/* REGISTER MODULE */

moduleHandlers.seasons = manageSeasons;

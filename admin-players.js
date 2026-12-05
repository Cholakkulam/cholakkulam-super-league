
"use strict";

/* =========================================
   CSL ADMIN — PLAYER MANAGEMENT
========================================= */

const playerPhotoBucket = "csl-player-photos";

const playerPositions = [
    "Goalkeeper",
    "Defender",
    "Midfielder",
    "Forward"
];

const playerBloodGroups = [
    "A+", "A-",
    "B+", "B-",
    "AB+", "AB-",
    "O+", "O-",
    "Unknown"
];

const playerStatuses = [
    "Active",
    "Inactive",
    "Suspended",
    "Provisional"
];


/* FORM HELPERS */

function playerField(
    name,
    label,
    value = "",
    type = "text",
    required = false
) {

    return `
        <div class="form-group">

            <label for="pf_${name}">
                ${esc(label)}
                ${required ? "*" : ""}
            </label>

            <input
                id="pf_${name}"
                name="${name}"
                type="${type}"
                value="${esc(value ?? "")}"
                ${required ? "required" : ""}
            >

        </div>
    `;
}

function playerSelect(
    name,
    label,
    options,
    selected,
    optional = true
) {

    return `
        <div class="form-group">

            <label for="pf_${name}">
                ${esc(label)}
            </label>

            <select id="pf_${name}"
                    name="${name}"
                    ${optional ? "" : "required"}>

                ${optional
                    ? '<option value="">Select</option>'
                    : ""}

                ${options.map(option => `
                    <option
                        value="${esc(option)}"
                        ${option === selected
                            ? "selected" : ""}>
                        ${esc(option)}
                    </option>
                `).join("")}

            </select>

        </div>
    `;
}

function playerTextarea(name, label, value) {

    return `
        <div class="form-group">

            <label for="pf_${name}">
                ${esc(label)}
            </label>

            <textarea
                id="pf_${name}"
                name="${name}"
                rows="3"
            >${esc(value || "")}</textarea>

        </div>
    `;
}


/* AGE CALCULATION */

function playerAge(dob) {

    if (!dob) return null;

    const birth = new Date(dob + "T00:00:00Z");

    if (Number.isNaN(birth.getTime())) {
        return null;
    }

    const today = new Date(
        Date.now() + 330 * 60000
    );

    let age =
        today.getUTCFullYear() -
        birth.getUTCFullYear();

    const month =
        today.getUTCMonth() -
        birth.getUTCMonth();

    if (
        month < 0 ||
        (
            month === 0 &&
            today.getUTCDate() < birth.getUTCDate()
        )
    ) {
        age--;
    }

    return age;
}


/* PHONE NORMALIZATION */

function playerNormalizePhone(value) {

    let phone = String(value || "")
        .replace(/\D/g, "");

    if (
        phone.length === 12 &&
        phone.startsWith("91")
    ) {
        phone = phone.slice(2);
    }

    if (
        phone.length === 11 &&
        phone.startsWith("0")
    ) {
        phone = phone.slice(1);
    }

    return phone;
}


/* PRIVATE PHOTO UPLOAD */

async function uploadPlayerPhoto(file) {

    requireAdmin();

    validateSeasonLogo(file);

    const extensions = {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp"
    };

    const path =
        `players/${crypto.randomUUID()}.${extensions[file.type]}`;

    const { error } = await DB.storage
        .from(playerPhotoBucket)
        .upload(path, file, {
            contentType: file.type,
            cacheControl: "60",
            upsert: false
        });

    if (error) throw error;

    return path;
}


/* PRIVATE PHOTO PREVIEW */

async function playerSignedPhoto(path) {

    if (!path) return "";

    requireAdmin();

    const { data, error } = await DB.storage
        .from(playerPhotoBucket)
        .createSignedUrl(path, 300);

    if (error) {

        console.error("Photo preview:", error.message);

        return "";
    }

    return data?.signedUrl || "";
}


/* PLAYER LIST */

let playerSeasonScope = null;
async function managePlayers() {

    requireAdmin();

    const version = adminState.authVersion;

    const seasons = adminState.seasons || [];
    const chosen = playerSeasonScope ?? String(adminState.seasonId || seasons.find(s => s.season_number === 11)?.id || seasons[0]?.id || "all");
    playerSeasonScope = chosen;
    const season = seasons.find(s => String(s.id) === chosen);
    const editable = season && !["Completed", "Cancelled"].includes(season.status);
    $("moduleActions").innerHTML = `
        <button id="addPlayerButton"
                class="primary-button"
                type="button">

            ${icon("user-plus")}
            Add New Player

        </button>
        ${editable ? '<button class="action-button" id="addExistingSeasonPlayer" type="button">+ Add Existing Player</button><button class="action-button" id="syncSeasonPlayers" type="button">Sync Confirmed Registrations</button>' : ''}
    `;
    $("addPlayerButton").disabled = chosen !== "all" && !editable;
    $("addPlayerButton").onclick = () => openPlayerForm(null, editable ? season.id : null);

    $("moduleFilters").innerHTML = `
        <select id="playerSeasonFilter">${seasons.map(s => `<option value="${esc(s.id)}" ${String(s.id) === chosen ? "selected" : ""}>Season ${esc(s.season_number)} — ${esc(s.year || "")}</option>`).join("")}<option value="all" ${chosen === "all" ? "selected" : ""}>All Players</option></select>

        <input
            id="playerSearch"
            type="search"
            placeholder="Search name or player ID..."
        >

        <select id="playerPositionFilter">

            <option value="">All Positions</option>

            ${playerPositions.map(p => `
                <option value="${esc(p)}">
                    ${esc(p)}
                </option>
            `).join("")}

        </select>

        <select id="playerStatusFilter">

            <option value="">All Status</option>

            ${playerStatuses.map(p => `
                <option value="${esc(p)}">
                    ${esc(p)}
                </option>
            `).join("")}

        </select>
    `;

    const [master, memberships] = await Promise.all([
        getRecords("players", {order:"full_name"}),
        chosen === "all" ? Promise.resolve([]) : getRecords("season_players", {filters:{season_id:chosen}})
    ]);
    const membership = new Map(memberships.map(r => [String(r.player_id),r]));
    const rows = chosen === "all" ? master : master.filter(p => membership.has(String(p.id)) && membership.get(String(p.id)).squad_status !== "Withdrawn");

    if (
        version !== adminState.authVersion ||
        !adminState.authorized ||
        adminState.currentModule !== "players"
    ) return;

    $("playerSeasonFilter").onchange = () => {playerSeasonScope = $("playerSeasonFilter").value; openModule("players");};
    if (editable) {
        $("addExistingSeasonPlayer").onclick = () => chooseExistingSeasonPlayer(master, membership, season, version);
        $("syncSeasonPlayers").onclick = async () => {
            if (!confirm("Add confirmed registrations to this season? Existing squad records will not be changed.")) return;
            try {
                teamCheckSession(version); if (!(await verifyAdmin())) throw new Error("Admin required");
                const regs = await getRecords("registrations", {filters:{season_id:season.id,registration_status:"Confirmed"}});
                const pending = regs.filter(r => r.player_id && !membership.has(String(r.player_id))).map(r => ({season_id:season.id,player_id:r.player_id,playing_position:r.playing_position,squad_status:"Unassigned"}));
                if (pending.length) { const {error} = await DB.from("season_players").upsert(pending,{onConflict:"season_id,player_id",ignoreDuplicates:true}); if(error) throw error; }
                toast("Registration sync completed."); await openModule("players");
            } catch(e) {toast(e.message);}
        };
    }
    const content = $("moduleContent");

    function renderPlayers() {

        const search = $("playerSearch")
            .value.trim().toLowerCase();

        const position =
            $("playerPositionFilter").value;

        const status =
            $("playerStatusFilter").value;

        const filtered = rows.filter(p => {

            const text = [
                p.full_name,
                p.player_code,
                p.phone,
                p.place
            ].join(" ").toLowerCase();

            return (
                text.includes(search) &&
                (!position ||
                    p.playing_position === position) &&
                (!status ||
                    p.player_status === status)
            );
        });

        if (!filtered.length) {

            content.innerHTML = `
                <div class="empty-state">

                    ${icon("users")}

                    <h3>No Players Found</h3>

                    <p>Add a player or change the search.</p>

                </div>
            `;

            refreshIcons();
            return;
        }

        content.innerHTML = `

            <p style="margin-bottom:15px">
                ${filtered.length} player(s) found
            </p>

            <div class="record-grid">

                ${filtered.map(p => {

                    const age =
                        playerAge(p.date_of_birth);

                    return `
                        <div class="record-card">

                            <div style="
                                display:flex;
                                align-items:center;
                                gap:14px;
                                margin-bottom:15px;
                            ">

                                <div class="team-logo"
                                     style="
                                        width:65px;
                                        height:65px;
                                        overflow:hidden;
                                        flex-shrink:0;
                                     ">

                                    <img
                                        data-player-photo="${esc(p.id)}"
                                        alt="Player photo"
                                        hidden
                                        style="
                                            width:100%;
                                            height:100%;
                                            object-fit:cover;
                                        "
                                    >

                                    <span
                                        data-photo-placeholder="${esc(p.id)}">
                                        ${icon("user-round")}
                                    </span>

                                </div>

                                <div>

                                    <h3>
                                        ${esc(p.full_name)}
                                    </h3>

                                    <p style="color:var(--gold)">
                                        ${esc(p.player_code)}
                                    </p>

                                </div>

                            </div>

                            <p>Position:
                                ${esc(p.playing_position || "—")}
                            </p>

                            <p>Age:
                                ${age === null ? "—" : age}
                            </p>

                            <p>Place:
                                ${esc(p.place || "—")}
                            </p>

                            <p>Phone:
                                ${esc(p.phone || "—")}
                            </p>

                            <p>Status:

                                <span class="admin-status
                                    ${p.player_status === "Active"
                                        ? "active" : ""}">

                                    ${esc(p.player_status)}

                                </span>

                            </p>

                            ${chosen !== "all" ? `<p>Squad: ${esc(membership.get(String(p.id))?.squad_status || "—")}</p>` : ""}
                            <div class="record-actions">
                                ${editable ? `<button class="action-button" data-remove-season-player="${esc(p.id)}">${icon("trash-2")} Remove</button>` : ""}

                                <button
                                    class="action-button"
                                    data-edit-player="${esc(p.id)}">

                                    ${icon("pencil")}
                                    Edit Player

                                </button>

                                <button
                                    class="action-button"
                                    data-player-history="${esc(p.id)}">

                                    ${icon("history")}
                                    History

                                </button>

                            </div>

                        </div>
                    `;

                }).join("")}

            </div>
        `;

        content.querySelectorAll("[data-edit-player]")
            .forEach(button => {

                button.onclick = () => {

                    const player = rows.find(p =>
                        String(p.id) ===
                        button.dataset.editPlayer
                    );

                    if (player) openPlayerForm(player);
                };
            });

        content.querySelectorAll("[data-player-history]")
            .forEach(button => {

                button.onclick = () => {

                    const player = rows.find(p =>
                        String(p.id) ===
                        button.dataset.playerHistory
                    );

                    if (player) showPlayerHistory(player);
                };
            });

        content.querySelectorAll("[data-remove-season-player]").forEach(b => b.onclick = async () => {
            const r = membership.get(b.dataset.removeSeasonPlayer);
            if (!r || !confirm("Remove this player from this season only? Master profile and old seasons remain unchanged.")) return;
            try {
                teamCheckSession(version); if (!(await verifyAdmin())) throw new Error("Admin required");
                if (r.squad_status !== "Unassigned" || r.team_id) throw new Error("Remove team assignment first.");
                for (const table of ["auctions","match_lineups","awards"]) {
                    const {data,error} = await DB.from(table).select("id").eq("season_id",season.id).eq("player_id",r.player_id).limit(1);
                    if(error) throw error; if(data.length) throw new Error("Player has linked " + table + " records. Resolve those first.");
                }
                const {data,error} = await DB.from("season_players").delete().eq("id",r.id).eq("season_id",season.id).eq("squad_status","Unassigned").is("team_id",null).select("id");
                if(error) throw error; if(!data.length) throw new Error("Player record changed. Refresh and retry.");
                toast("Removed from season. Master profile retained."); await openModule("players");
            } catch(e) {toast(e.message);}
        });
        refreshIcons();
        loadPlayerCardPhotos(filtered, version);
    }

    $("playerSearch").oninput = renderPlayers;

    $("playerPositionFilter").onchange = renderPlayers;

    $("playerStatusFilter").onchange = renderPlayers;

    renderPlayers();
}


/* LOAD PLAYER PHOTOS */

async function loadPlayerCardPhotos(rows, version) {

    const images = rows.filter(p => p.photo_path);

    for (let i = 0; i < images.length; i += 10) {

        if (
            version !== adminState.authVersion ||
            !adminState.authorized ||
            adminState.currentModule !== "players"
        ) return;

        await Promise.allSettled(

            images.slice(i, i + 10).map(async p => {

                const img = document.querySelector(
                    `[data-player-photo="${p.id}"]`
                );

                const placeholder = document.querySelector(
                    `[data-photo-placeholder="${p.id}"]`
                );

                if (!img) return;

                const url =
                    await playerSignedPhoto(p.photo_path);

                if (
                    !url ||
                    version !== adminState.authVersion ||
                    !adminState.authorized ||
                    !img.isConnected
                ) return;

                img.onload = () => {

                    img.hidden = false;

                    if (placeholder) {
                        placeholder.hidden = true;
                    }
                };

                img.src = url;
            })
        );
    }
}


/* ADD / EDIT PLAYER */

async function openPlayerForm(player = null, targetSeason = null) {

    requireAdmin();

    const p = player || {};

    const version = adminState.authVersion;

    $("dialogTitle").textContent =
        player ? "Edit Player" : "Add Player";

    $("dialogError").hidden = true;

    $("dialogContent").innerHTML = `

        <div class="admin-info">

            Player ID:

            <strong>
                ${esc(p.player_code ||
                    "Automatically generated")}
            </strong>

        </div>

        <h3 class="form-section-title">
            Player Photo
        </h3>

        <div class="upload-area">

            <img
                id="playerPhotoPreview"
                class="upload-preview"
                alt="Player photo"
                hidden
                style="
                    width:120px;
                    height:120px;
                    object-fit:cover;
                "
            >

            <div id="playerPhotoPlaceholder">
                ${icon("user-round")}
            </div>

            <h3>Upload Player Photo</h3>

            <p>JPG, PNG or WEBP — Maximum 2 MB</p>

            <input
                id="playerPhotoFile"
                name="photo_file"
                type="file"
                accept="image/jpeg,image/png,image/webp"
            >

            ${p.photo_path ? `
                <label>
                    <input
                        type="checkbox"
                        name="remove_photo"
                        id="removePlayerPhoto"
                    >
                    Remove current photo
                </label>
            ` : ""}

        </div>

        <h3 class="form-section-title">
            Personal Information
        </h3>

        ${playerField(
            "full_name",
            "Full Name",
            p.full_name,
            "text",
            true
        )}

        <div class="form-row">

            ${playerField(
                "date_of_birth",
                "Date of Birth",
                p.date_of_birth,
                "date"
            )}

            <div class="form-group">

                <label>Age</label>

                <input
                    id="playerAgePreview"
                    value="${playerAge(p.date_of_birth) ?? ""}"
                    placeholder="Automatic"
                    readonly
                >

            </div>

        </div>

        ${playerField(
            "place",
            "Place / Area",
            p.place
        )}

        ${playerSelect(
            "playing_position",
            "Playing Position",
            playerPositions,
            p.playing_position
        )}

        <h3 class="form-section-title">
            Contact Information — Private
        </h3>

        ${playerField(
            "phone",
            "WhatsApp Number",
            p.phone,
            "tel"
        )}

        ${playerField(
            "email",
            "Email Address",
            p.email,
            "email"
        )}

        <h3 class="form-section-title">
            Emergency Information — Private
        </h3>

        ${playerSelect(
            "blood_group",
            "Blood Group",
            playerBloodGroups,
            p.blood_group
        )}

        ${playerField(
            "emergency_contact",
            "Emergency Contact Number",
            p.emergency_contact,
            "tel"
        )}

        ${playerTextarea(
            "medical_conditions",
            "Medical Conditions",
            p.medical_conditions
        )}

        <h3 class="form-section-title">
            Player Settings
        </h3>

        ${playerSelect(
            "player_status",
            "Player Status",
            playerStatuses,
            p.player_status || "Active",
            false
        )}

        <div class="form-group">

            <label>
                <input
                    type="checkbox"
                    name="profile_publish_consent"
                    ${p.profile_publish_consent
                        ? "checked" : ""}
                >
                Player has consented to public profile
            </label>

        </div>

        <div class="form-group">

            <label>
                <input
                    type="checkbox"
                    name="guardian_consent"
                    ${p.guardian_consent
                        ? "checked" : ""}
                >
                Guardian consent obtained (Under 18)
            </label>

        </div>

        ${playerTextarea(
            "admin_notes",
            "Admin Notes — Private",
            p.admin_notes
        )}

        <div class="admin-info">

            Contact details, medical information
            and private photos are not published
            automatically.

        </div>
    `;

    const preview = $("playerPhotoPreview");

    const placeholder =
        $("playerPhotoPlaceholder");

    const fileInput = $("playerPhotoFile");

    const removeInput = $("removePlayerPhoto");

    let localURL = null;

    let existingURL = "";

    function displayPhoto(url) {

        if (url) {

            preview.src = url;
            preview.hidden = false;
            placeholder.hidden = true;

        } else {

            preview.removeAttribute("src");
            preview.hidden = true;
            placeholder.hidden = false;
        }
    }

    function clearLocalURL() {

        if (localURL) {

            URL.revokeObjectURL(localURL);

            localURL = null;
        }
    }

    fileInput.onchange = () => {

        const file = fileInput.files[0];

        clearLocalURL();

        $("dialogError").hidden = true;

        try {

            if (!file) {

                displayPhoto(
                    removeInput?.checked
                        ? "" : existingURL
                );

                return;
            }

            validateSeasonLogo(file);

            if (removeInput) {
                removeInput.checked = false;
            }

            localURL = URL.createObjectURL(file);

            displayPhoto(localURL);

        } catch (error) {

            fileInput.value = "";

            displayPhoto(
                removeInput?.checked
                    ? "" : existingURL
            );

            $("dialogError").textContent =
                error.message;

            $("dialogError").hidden = false;
        }
    };

    if (removeInput) {

        removeInput.onchange = () => {

            fileInput.value = "";

            clearLocalURL();

            displayPhoto(
                removeInput.checked
                    ? "" : existingURL
            );
        };
    }

    $("adminDialog").addEventListener(
        "close",
        clearLocalURL,
        { once: true }
    );

    $("pf_date_of_birth").oninput = event => {

        $("playerAgePreview").value =
            playerAge(event.target.value) ?? "";
    };

    bindPlayerSave(player, version, targetSeason);

    $("adminDialog").showModal();

    refreshIcons();

    if (p.photo_path) {

        existingURL =
            await playerSignedPhoto(p.photo_path);

        if (
            preview.isConnected &&
            version === adminState.authVersion &&
            adminState.authorized &&
            !fileInput.files.length &&
            !removeInput?.checked
        ) {

            displayPhoto(existingURL);
        }
    }
}


/* SAVE PLAYER */

function bindPlayerSave(player, version, targetSeason) {

    $("saveRecordButton").hidden = false;

    $("saveRecordButton").disabled = false;

    $("recordForm").onsubmit = async event => {

        event.preventDefault();

        if ($("saveRecordButton").disabled) return;

        const form = new FormData($("recordForm"));

        const value = name =>
            String(form.get(name) ?? "").trim();

        const nullable = name =>
            value(name) || null;

        const file = $("playerPhotoFile").files[0];

        const dialog = $("adminDialog");

        const preventClose = e => e.preventDefault();

        $("dialogError").hidden = true;

        $("saveRecordButton").disabled = true;
        $("dialogClose").disabled = true;
        $("dialogCancel").disabled = true;

        dialog.addEventListener("cancel", preventClose);

        $("saveRecordButton").innerHTML =
            `${icon("loader-circle")} Saving...`;

        refreshIcons();

        try {

            teamCheckSession(version);

            if (!(await verifyAdmin())) {

                throw new Error(
                    "Administrator permission required."
                );
            }

            const name = value("full_name");

            const dob = nullable("date_of_birth");

            const age = playerAge(dob);

            const phone = playerNormalizePhone(
                value("phone")
            );

            const emergency = playerNormalizePhone(
                value("emergency_contact")
            );

            if (!name) {

                throw new Error(
                    "Full name is required."
                );
            }

            if (
                dob &&
                (age === null || age < 15 || age > 120)
            ) {

                throw new Error(
                    "Player must be at least 15 years old."
                );
            }

            if (
                phone &&
                !/^[6-9][0-9]{9}$/.test(phone)
            ) {

                throw new Error(
                    "Enter a valid 10-digit mobile number."
                );
            }

            if (
                emergency &&
                !/^[0-9]{10}$/.test(emergency)
            ) {

                throw new Error(
                    "Enter a valid emergency contact number."
                );
            }

            const consent =
                form.has("profile_publish_consent");

            const guardian =
                form.has("guardian_consent");

            if (consent && age === null) {

                throw new Error(
                    "Date of birth is required before publishing a profile."
                );
            }

            if (
                consent &&
                age < 18 &&
                !guardian
            ) {

                throw new Error(
                    "Guardian consent is required for players under 18."
                );
            }

            /* DUPLICATE CHECK */

            if (!player) {

                const existing =
                    await getRecords("players", {
                        columns:
                            "id,full_name,phone,player_code"
                    });

                const possible = existing.filter(p =>

                    p.full_name.trim().toLowerCase() ===
                        name.toLowerCase()

                    ||

                    (
                        phone &&
                        playerNormalizePhone(p.phone) === phone
                    )
                );

                if (possible.length) {

                    const matches = possible.map(p =>
                        `${p.full_name} (${p.player_code})`
                    ).join("\n");

                    if (!confirm(
                        "Possible existing player:\n\n" +
                        matches +
                        "\n\nCreate a separate player only " +
                        "if this is a different person."
                    )) {

                        throw new Error(
                            "Please check the existing player record."
                        );
                    }
                }
            }

            teamCheckSession(version);

            let photoPath =
                player?.photo_path || null;

            if (form.has("remove_photo")) {

                photoPath = null;
            }

            if (file) {

                $("saveRecordButton").innerHTML =
                    `${icon("upload")} Uploading Photo...`;

                refreshIcons();

                photoPath =
                    await uploadPlayerPhoto(file);
            }

            teamCheckSession(version);

            const payload = {

                full_name: name,

                date_of_birth: dob,

                phone: phone || null,

                email: nullable("email"),

                place: nullable("place"),

                playing_position:
                    nullable("playing_position"),

                photo_path: photoPath,

                blood_group:
                    nullable("blood_group"),

                emergency_contact:
                    emergency || null,

                medical_conditions:
                    nullable("medical_conditions"),

                player_status:
                    value("player_status"),

                profile_publish_consent:
                    consent,

                guardian_consent:
                    guardian,

                admin_notes:
                    nullable("admin_notes")
            };

            if (
                !consent ||
                file ||
                form.has("remove_photo")
            ) {

                payload.public_photo_url = null;
            }

            const request = player

                ? DB.from("players")
                    .update(payload)
                    .eq("id", player.id)

                : DB.from("players")
                    .insert(payload);

            const { data, error } = await request
                .select("id,player_code")
                .single();

            if (error) throw error;

            teamCheckSession(version);

            if (!player && targetSeason) {
                const {error: linkError} = await DB.from("season_players").insert({season_id:targetSeason,player_id:data.id,playing_position:payload.playing_position,squad_status:"Unassigned"});
                if(linkError) { closeDialog(); toast("Master player saved, season link failed. Use Add Existing Player: " + linkError.message); await openModule("players"); return; }
            }
            closeDialog();

            toast(
                player
                    ? "Player updated successfully."
                    : `Player added: ${data.player_code}`
            );

            if (adminState.currentModule === "players") {

                await openModule("players");
            }

        } catch (error) {

            if (
                version === adminState.authVersion &&
                adminState.authorized
            ) {

                $("dialogError").textContent =
                    error.message;

                $("dialogError").hidden = false;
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
    };
}


/* PLAYER SEASON HISTORY */

async function showPlayerHistory(player) {
    requireAdmin();
    const version = adminState.authVersion;
    const active = () => version === adminState.authVersion &&
        adminState.authorized && adminState.currentModule === "players";
    try {
        const [history, teams, auctions] = await Promise.all([
            getRecords("season_players", { filters: { player_id: player.id } }),
            getRecords("teams", { columns: "id,team_name" }),
            getRecords("auctions", { filters: { player_id: player.id } })
        ]);
        if (!active() || $("adminDialog").open) return;
        const seasonFor = r => adminState.seasons.find(s => String(s.id) === String(r.season_id));
        const val = v => esc(v ?? "—");
        const metric = (label, value) => `<div style="background:#20372a;border-radius:8px;padding:12px;text-align:center;min-width:0"><p style="font-size:12px">${esc(label)}</p><strong style="font-size:20px;color:var(--gold)">${val(value)}</strong></div>`;
        const grid = items => `<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:12px 0">${items.join("")}</div>`;
        history.sort((a,b) => (seasonFor(b)?.season_number ?? 0) - (seasonFor(a)?.season_number ?? 0));
        $("dialogTitle").textContent = "Player History";
        $("dialogError").hidden = true;
        $("dialogContent").innerHTML = `
            <div class="admin-info"><strong>${esc(player.full_name)}</strong><p>${esc(player.player_code)}</p><p>Position: ${val(player.playing_position)}</p></div>
            <h3 class="form-section-title">Season History (${history.length})</h3>
            ${history.length ? history.map(r => {
                const season = seasonFor(r);
                const team = teams.find(t => String(t.id) === String(r.team_id));
                const auction = auctions.find(a => String(a.season_id) === String(r.season_id));
                const manual = season?.player_stats_mode === "Manual";
                return `<div class="record-card" style="margin-bottom:12px">
                    <h3>${val(season?.season_name || "Season")} ${season?.year ? `· ${val(season.year)}` : ""}</h3>
                    <p>Team: ${val(team?.team_name || "Unassigned")}</p>
                    <p>Position: ${val(r.playing_position)}</p>
                    <p>Squad Status: ${val(r.squad_status)}</p>
                    <p>Jersey Number: ${val(r.jersey_number)}</p>
                    <p>Auction Category: ${val(auction?.auction_category ?? r.auction_category)}</p>
                    <p>Auction Status: ${val(auction?.auction_status)}</p>
                    ${grid([metric("Market Value",auction?.market_value),metric("Auction Price",auction?.auction_price)])}
                    <h3 class="form-section-title">Player Statistics</h3>
                    ${manual ? grid([metric("Matches",r.historical_matches),metric("Goals",r.historical_goals),metric("Assists",r.historical_assists),metric("Yellow Cards",r.historical_yellow_cards),metric("Red Cards",r.historical_red_cards),metric("Clean Sheets",r.historical_clean_sheets),metric("Man of the Match",r.historical_man_of_match)]) : '<p>Automatic match statistics are not displayed in this history view yet.</p>'}
                    <p style="font-size:12px;opacity:.8">— = Not recorded</p>
                </div>`;
            }).join("") : `<div class="empty-state">${icon("history")}<h3>No Season History</h3><p>Season records will appear here.</p></div>`}
        `;
        $("saveRecordButton").hidden = true;
        $("recordForm").onsubmit = event => event.preventDefault();
        $("adminDialog").addEventListener("close", () => {
            $("saveRecordButton").hidden = false;
        }, { once: true });
        $("adminDialog").showModal();
        refreshIcons();
    } catch (error) {
        if (active()) toast(error.message);
    }
}


/* REGISTER PLAYER MODULE */

moduleHandlers.players = managePlayers;

async function chooseExistingSeasonPlayer(master, membership, season, version) {
    requireAdmin();
    const available = master.filter(p => p.player_status === "Active" && !membership.has(String(p.id)));
    $("dialogTitle").textContent = "Add Existing Player — Season " + season.season_number;
    $("dialogError").hidden = true;
    $("dialogContent").innerHTML = `<div class="form-group"><label>Player</label><select id="existingSeasonPlayer" required><option value="">Select player</option>${available.map(p => `<option value="${esc(p.id)}">${esc(p.full_name)} — ${esc(p.player_code)}</option>`).join("")}</select></div>`;
    $("saveRecordButton").hidden = false; $("saveRecordButton").disabled = false;
    $("recordForm").onsubmit = async e => {
        e.preventDefault(); if($("saveRecordButton").disabled) return;
        const p = available.find(p => String(p.id) === $("existingSeasonPlayer").value); if(!p) return;
        $("saveRecordButton").disabled = true;
        try {teamCheckSession(version); if(!(await verifyAdmin())) throw new Error("Admin required");
            const {error} = await DB.from("season_players").insert({season_id:season.id,player_id:p.id,playing_position:p.playing_position,squad_status:"Unassigned"});
            if(error) throw error; closeDialog(); toast("Player added to season."); await openModule("players");
        } catch(e) {$("dialogError").textContent=e.message; $("dialogError").hidden=false;}
        finally {$("saveRecordButton").disabled=false;}
    };
    $("adminDialog").showModal(); refreshIcons();
}

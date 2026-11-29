
"use strict";

/* CSL ADMIN — TEAM MANAGEMENT */

const teamState = {
    mode: "all"
};

function teamField(name, label, value = "", type = "text", required = false) {
    return `
        <div class="form-group">
            <label>${esc(label)}</label>
            <input
                name="${name}"
                type="${type}"
                value="${esc(value ?? "")}"
                ${required ? "required" : ""}
                ${type === "number" ? 'min="0" step="1"' : ""}
            >
        </div>
    `;
}

function teamImageField(name, label, url) {

    const src = seasonSafeImage(url);

    return `
        <div class="form-group">
            <label>${esc(label)}</label>

            <div class="upload-area">

                <img
                    id="preview_${name}"
                    class="upload-preview"
                    alt="${esc(label)}"
                    ${src ? `src="${esc(src)}"` : "hidden"}
                    style="object-fit:contain"
                >

                <p>JPG, PNG or WEBP — Max 2 MB</p>

                <input
                    type="file"
                    name="${name}"
                    data-team-image="${name}"
                    accept="image/jpeg,image/png,image/webp"
                >

                ${src ? `
                    <label>
                        <input
                            type="checkbox"
                            name="remove_${name}"
                        >
                        Remove current image
                    </label>
                ` : ""}

            </div>
        </div>
    `;
}

function teamColorField(value) {

    const color = /^#[0-9a-f]{6}$/i.test(value || "")
        ? value
        : "#183b27";

    return `
        <div class="form-group">
            <label>Jersey Colour</label>

            <input
                type="color"
                name="jersey_color"
                value="${esc(color)}"
                style="height:50px;width:100%"
            >
        </div>
    `;
}

function teamBindPreviews() {

    const urls = [];

    document.querySelectorAll("[data-team-image]")
        .forEach(input => {

            const name = input.dataset.teamImage;
            const preview = $("preview_" + name);
            const original = preview.getAttribute("src");

            input.onchange = () => {

                const file = input.files[0];

                try {

                    if (!file) return;

                    validateSeasonLogo(file);

                    const url = URL.createObjectURL(file);

                    urls.push(url);

                    preview.src = url;
                    preview.hidden = false;

                    const remove = $("recordForm")
                        .elements["remove_" + name];

                    if (remove) remove.checked = false;

                    $("dialogError").hidden = true;

                } catch (error) {

                    input.value = "";

                    if (original) {
                        preview.src = original;
                        preview.hidden = false;
                    } else {
                        preview.removeAttribute("src");
                        preview.hidden = true;
                    }

                    $("dialogError").textContent =
                        error.message;

                    $("dialogError").hidden = false;
                }
            };
        });

    $("adminDialog").addEventListener(
        "close",
        () => urls.forEach(url =>
            URL.revokeObjectURL(url)
        ),
        { once: true }
    );
}


/* IMAGE UPLOAD */

async function uploadTeamImage(file, folder) {

    requireAdmin();

    validateSeasonLogo(file);

    const extensions = {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp"
    };

    const path =
        `teams/${folder}/${crypto.randomUUID()}.${extensions[file.type]}`;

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

    return data.publicUrl;
}

async function teamResolveImage(
    form, name, existing, folder
) {

    const file = form.get(name);

    if (file instanceof File && file.size > 0) {
        return await uploadTeamImage(file, folder);
    }

    if (form.has("remove_" + name)) {
        return null;
    }

    return existing || null;
}


/* TEAM LIST */

async function manageTeams() {

    requireAdmin();

    const version = adminState.authVersion;
    const seasonId = adminState.seasonId;

    const [teams, seasonTeams, wallets] =
        await Promise.all([

            getRecords("teams", {
                order: "team_name"
            }),

            getRecords("season_teams", {
                season: true
            }),

            getRecords("team_wallets", {
                season: true
            })

        ]);

    if (
        version !== adminState.authVersion ||
        !adminState.authorized ||
        adminState.currentModule !== "teams" ||
        seasonId !== adminState.seasonId
    ) return;

    $("moduleActions").innerHTML = `
        <button id="addTeamButton"
                class="primary-button">
            ${icon("plus")}
            Add Team
        </button>

        <button id="assignTeamButton"
                class="secondary-button"
                ${seasonId ? "" : "disabled"}>
            ${icon("calendar-plus")}
            Add Team to Season
        </button>
    `;

    $("moduleFilters").innerHTML = `
        <select id="teamViewMode">
            <option value="all"
                ${teamState.mode === "all" ? "selected" : ""}>
                All Teams
            </option>
            <option value="season"
                ${teamState.mode === "season" ? "selected" : ""}>
                Selected Season Teams
            </option>
        </select>

        <input
            id="teamSearch"
            type="search"
            placeholder="Search teams..."
        >
    `;

    $("addTeamButton").onclick =
        () => openTeamForm();

    $("assignTeamButton").onclick =
        () => openSeasonTeamForm(teams, seasonTeams);

    $("teamViewMode").onchange = event => {
        teamState.mode = event.target.value;
        openModule("teams");
    };

    const visibleTeams = teamState.mode === "season"
        ? teams.filter(t =>
            seasonTeams.some(st =>
                String(st.team_id) === String(t.id)
            )
        )
        : teams;

    if (!visibleTeams.length) {

        $("moduleContent").innerHTML = `
            <div class="empty-state">
                ${icon("shield")}
                <h3>No Teams Available</h3>
                <p>Add a team to get started.</p>
            </div>
        `;

        refreshIcons();
        return;
    }

    $("moduleContent").innerHTML = `
        <div class="record-grid">

            ${visibleTeams.map(t => {

                const st = seasonTeams.find(s =>
                    String(s.team_id) === String(t.id)
                );

                const w = wallets.find(s =>
                    String(s.team_id) === String(t.id)
                );

                const logo = seasonSafeImage(t.logo_url);

                return `
                    <div class="record-card"
                         data-team-search="${esc(
                             t.team_name.toLowerCase()
                         )}">

                        <div style="
                            display:flex;
                            align-items:center;
                            gap:15px;
                            margin-bottom:15px;
                        ">

                            ${logo
                                ? `<img
                                    src="${esc(logo)}"
                                    alt="Team logo"
                                    style="
                                        width:65px;
                                        height:65px;
                                        object-fit:contain;
                                    "
                                   >`
                                : `<div class="team-logo">
                                    ${icon("shield")}
                                   </div>`
                            }

                            <div>
                                <h3>${esc(t.team_name)}</h3>
                                <p>${esc(t.short_name || "")}</p>
                            </div>

                        </div>

                        <p>Founder:
                            ${esc(t.founder_name || "—")}
                        </p>

                        <p>Status:
                            ${t.is_active ? "Active" : "Inactive"}
                        </p>

                        ${st ? `

                            <p>Manager:
                                ${esc(st.manager_name || "—")}
                            </p>

                            <p>Captain:
                                ${esc(st.captain_name || "—")}
                            </p>

                            <p>Budget:
                                ${esc(st.team_budget)}
                            </p>

                            <p>Amount Spent:
                                ${esc(w?.amount_spent ?? "—")}
                            </p>

                            <p>Remaining Balance:
                                ${esc(w?.remaining_balance ?? "—")}
                            </p>

                        ` : `
                            <p>Not assigned to selected season</p>
                        `}

                        <div class="record-actions">

                            <button
                                class="action-button"
                                data-edit-team="${esc(t.id)}">
                                ${icon("pencil")}
                                Edit Team
                            </button>

                            ${st ? `
                                <button
                                    class="action-button"
                                    data-edit-season-team="${esc(st.id)}">
                                    ${icon("settings")}
                                    Season Details
                                </button>
                            ` : ""}

                        </div>

                    </div>
                `;

            }).join("")}

        </div>
    `;

    $("teamSearch").oninput = event => {

        const search =
            event.target.value.toLowerCase().trim();

        document.querySelectorAll("[data-team-search]")
            .forEach(card => {
                card.hidden =
                    !card.dataset.teamSearch.includes(search);
            });
    };

    document.querySelectorAll("[data-edit-team]")
        .forEach(button => {

            button.onclick = () => {

                const team = teams.find(t =>
                    String(t.id) === button.dataset.editTeam
                );

                if (team) openTeamForm(team);
            };
        });

    document.querySelectorAll("[data-edit-season-team]")
        .forEach(button => {

            button.onclick = () => {

                const st = seasonTeams.find(t =>
                    String(t.id) === button.dataset.editSeasonTeam
                );

                if (st) {
                    openSeasonTeamForm(
                        teams,
                        seasonTeams,
                        st
                    );
                }
            };
        });

    refreshIcons();
}


/* ADD / EDIT TEAM */

function openTeamForm(team = null) {

    requireAdmin();

    const t = team || {};

    $("dialogTitle").textContent =
        team ? "Edit Team" : "Add Team";

    $("dialogError").hidden = true;

    $("dialogContent").innerHTML = `

        ${teamImageField(
            "logo_file",
            "Team Logo",
            t.logo_url
        )}

        ${teamField(
            "team_name",
            "Team Name",
            t.team_name,
            "text",
            true
        )}

        ${teamField(
            "short_name",
            "Short Name",
            t.short_name
        )}

        ${teamField(
            "founder_name",
            "Founder Name",
            t.founder_name
        )}

        ${teamField(
            "founded_year",
            "Founded Year",
            t.founded_year,
            "number"
        )}

        ${teamColorField(t.jersey_color)}

        ${teamImageField(
            "jersey_file",
            "Jersey Image",
            t.jersey_image_url
        )}

        <div class="form-group">

            <label>About Team</label>

            <textarea
                name="description"
                rows="5"
            >${esc(t.description || "")}</textarea>

        </div>

        <div class="form-group">

            <label>
                <input
                    type="checkbox"
                    name="is_active"
                    ${t.is_active !== false ? "checked" : ""}
                >
                Active Team
            </label>

        </div>
    `;

    teamBindPreviews();

    teamBindSave(async (form, version) => {

        const value = name =>
            String(form.get(name) ?? "").trim();

        const nullable = name =>
            value(name) || null;

        const year = value("founded_year")
            ? Number(value("founded_year"))
            : null;

        if (!value("team_name")) {
            throw new Error("Team name is required.");
        }

        if (
            year !== null &&
            (!Number.isInteger(year) ||
                year < 1800 ||
                year > new Date().getFullYear())
        ) {
            throw new Error("Enter a valid founded year.");
        }

        const payload = {

            team_name: value("team_name"),

            short_name: nullable("short_name"),

            founder_name: nullable("founder_name"),

            founded_year: year,

            jersey_color: value("jersey_color"),

            description: nullable("description"),

            is_active: form.has("is_active"),

            logo_url: await teamResolveImage(
                form,
                "logo_file",
                t.logo_url,
                "logos"
            ),

            jersey_image_url: await teamResolveImage(
                form,
                "jersey_file",
                t.jersey_image_url,
                "jerseys"
            )
        };

        teamCheckSession(version);

        const request = team
            ? DB.from("teams")
                .update(payload)
                .eq("id", team.id)
            : DB.from("teams")
                .insert(payload);

        const { error } = await request
            .select("id")
            .single();

        if (error) throw error;

        return team
            ? "Team updated successfully."
            : "Team added successfully.";
    });

    $("adminDialog").showModal();

    refreshIcons();
}


/* SEASON TEAM DETAILS */

function openSeasonTeamForm(
    teams,
    seasonTeams,
    record = null
) {

    requireAdmin();

    const seasonId = adminState.seasonId;

    const season = adminState.seasons.find(s =>
        String(s.id) === String(seasonId)
    );

    if (!season) {
        toast("Select a season first.");
        return;
    }

    const available = record
        ? teams.filter(t =>
            String(t.id) === String(record.team_id)
        )
        : teams.filter(t =>
            t.is_active &&
            !seasonTeams.some(st =>
                String(st.team_id) === String(t.id)
            )
        );

    if (!available.length) {

        toast("No available teams. Add a new team first.");

        return;
    }

    const r = record || {};

    $("dialogTitle").textContent =
        record ? "Edit Season Team" : "Add Team to Season";

    $("dialogError").hidden = true;

    $("dialogContent").innerHTML = `

        <div class="admin-info">
            Season: <strong>${esc(season.season_name)}</strong>
        </div>

        <div class="form-group">

            <label>Select Team</label>

            <select name="team_id" required>

                ${available.map(t => `
                    <option value="${esc(t.id)}">
                        ${esc(t.team_name)}
                    </option>
                `).join("")}

            </select>

        </div>

        ${teamField(
            "manager_name",
            "Manager Name",
            r.manager_name
        )}

        ${teamField(
            "captain_name",
            "Captain Name",
            r.captain_name
        )}

        ${teamImageField(
            "team_photo_file",
            "Team Photo",
            r.team_photo_url
        )}

        ${teamColorField(
            r.jersey_color || available[0]?.jersey_color
        )}

        ${teamImageField(
            "season_jersey_file",
            "Season Jersey Image",
            r.jersey_image_url
        )}

        ${teamField(
            "team_budget",
            "Team Budget",
            r.team_budget ?? 0,
            "number",
            true
        )}

        <div class="admin-info">

            Amount Spent and Remaining Balance
            will be calculated automatically
            from auction records.

        </div>
    `;

    teamBindPreviews();

    teamBindSave(async (form, version) => {

        const value = name =>
            String(form.get(name) ?? "").trim();

        const budget = Number(value("team_budget"));

        if (
            !Number.isFinite(budget) ||
            budget < 0
        ) {
            throw new Error("Enter a valid team budget.");
        }

        const teamId = value("team_id");

        if (!available.some(t =>
            String(t.id) === teamId
        )) {
            throw new Error("Select a valid team.");
        }

        const { data: wallet, error: walletError } =
            await DB.from("team_wallets")
                .select("amount_spent")
                .eq("season_id", seasonId)
                .eq("team_id", teamId)
                .maybeSingle();

        if (walletError) throw walletError;

        if (budget < Number(wallet?.amount_spent || 0)) {
            throw new Error(
                "Budget cannot be below the amount already spent."
            );
        }

        const payload = {

            season_id: seasonId,

            team_id: teamId,

            manager_name: value("manager_name") || null,

            captain_name: value("captain_name") || null,

            jersey_color: value("jersey_color"),

            team_budget: budget,

            team_photo_url: await teamResolveImage(
                form,
                "team_photo_file",
                r.team_photo_url,
                "photos"
            ),

            jersey_image_url: await teamResolveImage(
                form,
                "season_jersey_file",
                r.jersey_image_url,
                "season-jerseys"
            )
        };

        teamCheckSession(version);

        const request = record
            ? DB.from("season_teams")
                .update(payload)
                .eq("id", record.id)
            : DB.from("season_teams")
                .insert(payload);

        const { error } = await request
            .select("id")
            .single();

        if (error) throw error;

        return record
            ? "Season team updated successfully."
            : "Team added to season successfully.";
    });

    $("adminDialog").showModal();

    refreshIcons();
}


/* SECURE SAVE HANDLER */

function teamCheckSession(version) {

    if (
        version !== adminState.authVersion ||
        !adminState.authorized
    ) {
        throw new Error("Session expired. Please login again.");
    }
}

function teamBindSave(handler) {

    const version = adminState.authVersion;

    $("saveRecordButton").disabled = false;

    $("recordForm").onsubmit = async event => {

        event.preventDefault();

        if ($("saveRecordButton").disabled) return;

        const form = new FormData($("recordForm"));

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

            teamCheckSession(version);

            const message = await handler(form, version);

            teamCheckSession(version);

            closeDialog();

            toast(message);

            if (adminState.currentModule === "teams") {
                await openModule("teams");
            }

        } catch (error) {

            if (
                version === adminState.authVersion &&
                adminState.authorized
            ) {

                $("dialogError").textContent =
                    error.code === "23505"
                    ? "This team or season entry already exists."
                    : error.message;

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


/* REGISTER MODULE */

moduleHandlers.teams = manageTeams;

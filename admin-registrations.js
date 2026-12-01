
"use strict";

(() => {

    let records = [];
    let players = [];
    let requestVersion = 0;

    function active(version) {
        return adminState.authorized &&
            adminState.currentModule === "registrations" &&
            version === requestVersion;
    }

    async function loadRegistrations() {

        requireAdmin();

        const version = ++requestVersion;
        const authVersion = adminState.authVersion;

        $("moduleActions").innerHTML = `
            <button type="button" id="regRefresh">
                ${icon("refresh-cw")} Refresh
            </button>
            <button type="button" id="regExport">
                ${icon("download")} Export CSV
            </button>
        `;

        $("moduleFilters").innerHTML = `
            <select id="regSeason">
                ${adminState.seasons.map(s => `
                    <option value="${esc(s.id)}"
                        ${String(s.id) ===
                          String(adminState.seasonId)
                          ? "selected" : ""}>
                        ${esc(s.season_name)}
                    </option>
                `).join("")}
            </select>

            <input id="regSearch"
                placeholder="Search name, phone or ID...">

            <select id="regStatus">
                <option value="">All Status</option>
                <option>Pending</option>
                <option>Confirmed</option>
                <option>Rejected</option>
                <option>Cancelled</option>
            </select>
        `;

        $("moduleContent").textContent =
            "Loading registrations...";

        const seasonId = $("regSeason").value;

        if (!seasonId) {
            $("moduleContent").textContent =
                "Please create a season first.";
            return;
        }

        const [registrationResult, playerResult] =
            await Promise.all([
                DB.from("registrations")
                    .select("*")
                    .eq("season_id", seasonId)
                    .order("registered_at", {
                        ascending: false
                    }),
                DB.from("players")
                    .select(`
                        id,
                        player_code,
                        full_name,
                        phone,
                        date_of_birth,
                        player_status
                    `)
                    .order("full_name")
            ]);

        if (!active(version) ||
            authVersion !== adminState.authVersion) {
            return;
        }

        if (registrationResult.error)
            throw registrationResult.error;

        if (playerResult.error)
            throw playerResult.error;

        records = registrationResult.data || [];
        players = playerResult.data || [];

        $("regSearch").oninput = render;
        $("regStatus").onchange = render;

        $("regSeason").onchange = () => {
            adminState.seasonId =
                $("regSeason").value;

            openModule("registrations");
        };

        $("regRefresh").onclick = () =>
            openModule("registrations");

        $("regExport").onclick = exportCSV;

        render();
    }

    function playerCode(r) {
        return players.find(p =>
            String(p.id) === String(r.player_id)
        )?.player_code || "";
    }

    function filteredRecords() {

        const search = $("regSearch")
            .value.trim().toLowerCase();

        const status = $("regStatus").value;

        return records.filter(r => {

            const text = [
                r.full_name,
                r.phone,
                r.registration_code,
                playerCode(r)
            ].join(" ").toLowerCase();

            return text.includes(search) &&
                (!status ||
                 r.registration_status === status);
        });
    }

    function render() {

        requireAdmin();

        const list = filteredRecords();

        const count = status =>
            records.filter(r =>
                r.registration_status === status
            ).length;

        $("moduleContent").innerHTML = `

            <div class="reg-summary">
                ${[
                    ["Total", records.length],
                    ["Pending", count("Pending")],
                    ["Confirmed", count("Confirmed")],
                    ["Rejected", count("Rejected")]
                ].map(([label, value]) => `
                    <div class="reg-stat">
                        <small>${esc(label)}</small>
                        <strong>${value}</strong>
                    </div>
                `).join("")}
            </div>

            <p>${list.length} registration(s) found</p>

            <div class="reg-grid">

                ${list.map(r => `

                    <article class="reg-card">

                        <img class="reg-photo"
                            data-reg-photo="${esc(r.id)}"
                            alt="Player photo"
                            hidden>

                        <h3>${esc(r.full_name)}</h3>

                        <p class="reg-gold">
                            ${esc(r.registration_code)}
                        </p>

                        <p>
                            Player ID:
                            ${esc(playerCode(r) || "Not linked")}
                        </p>

                        <p>
                            Position:
                            ${esc(r.playing_position)}
                        </p>

                        <p>
                            Jersey:
                            ${esc(r.jersey_size)}
                        </p>

                        <p>
                            Status:
                            ${esc(r.registration_status)}
                        </p>

                        <p>
                            Identity:
                            ${esc(r.identity_status)}
                        </p>

                        <div class="reg-buttons">

                            <button type="button"
                                data-reg-action="view"
                                data-id="${esc(r.id)}">
                                ${icon("eye")} View Details
                            </button>

                            ${r.registration_status === "Pending"
                              && !r.player_id ? `

                                <button type="button"
                                    data-reg-action="link"
                                    data-id="${esc(r.id)}">
                                    ${icon("link")}
                                    Link Existing
                                </button>

                                <button type="button"
                                    data-reg-action="create"
                                    data-id="${esc(r.id)}">
                                    ${icon("user-plus")}
                                    Create New Player
                                </button>

                            ` : ""}

                        </div>

                    </article>

                `).join("")}

            </div>

            ${list.length ? "" :
                "<p>No registrations found.</p>"}
        `;

        $("moduleContent")
            .querySelectorAll("[data-reg-action]")
            .forEach(button => {

                button.onclick = async () => {

                    const r = records.find(item =>
                        String(item.id) ===
                        button.dataset.id
                    );

                    if (!r) return;

                    try {

                        requireAdmin();

                        if (!(await verifyAdmin())) {
                            throw new Error(
                                "Administrator access required"
                            );
                        }

                        if (!adminState.authorized ||
                            adminState.currentModule !==
                            "registrations") return;

                        if (button.dataset.regAction === "view")
                            showDetails(r);

                        if (button.dataset.regAction === "link")
                            showLinkDialog(r);

                        if (button.dataset.regAction === "create")
                            showCreateDialog(r);

                    } catch (error) {
                        toast(error.message ||
                            "Unable to complete action");
                    }
                };
            });

        refreshIcons();
        loadPhotos();
    }

    async function loadPhotos() {

        const version = requestVersion;
        const authVersion = adminState.authVersion;

        const images = Array.from(
            $("moduleContent")
                .querySelectorAll("[data-reg-photo]")
        );

        for (const img of images) {

            if (!active(version) ||
                authVersion !== adminState.authVersion)
                return;

            const r = records.find(item =>
                String(item.id) ===
                img.dataset.regPhoto
            );

            if (!r?.photo_path) continue;

            try {

                const { data, error } = await DB.storage
                    .from("csl-player-photos")
                    .createSignedUrl(r.photo_path, 120);

                if (!error && data?.signedUrl &&
                    active(version) &&
                    authVersion === adminState.authVersion &&
                    img.isConnected) {

                    img.src = data.signedUrl;
                    img.hidden = false;
                }

            } catch {
                // Keep photo hidden if unavailable.
            }
        }
    }

    function showDialog(title, content) {

        $("dialogContent").innerHTML = `
            <h2 class="reg-gold">${esc(title)}</h2>
            ${content}
        `;

        $("dialogError").hidden = true;

        if (!$("adminDialog").open) {
            $("adminDialog").showModal();
        }

        refreshIcons();
    }

    function showDetails(r) {

        const fields = [
            ["Registration ID", r.registration_code],
            ["Permanent Player ID", playerCode(r)],
            ["Full Name", r.full_name],
            ["Date of Birth", r.date_of_birth],
            ["WhatsApp", r.phone],
            ["Email", r.email],
            ["Place", r.place],
            ["Position", r.playing_position],
            ["Jersey Size", r.jersey_size],
            ["Blood Group", r.blood_group],
            ["Emergency Contact", r.emergency_contact],
            ["Medical Conditions", r.medical_conditions],
            ["Played Before", r.played_before ? "Yes" : "No"],
            ["Experience Rating", r.previous_experience_rating],
            ["Terms Accepted", r.terms_accepted ? "Yes" : "No"],
            ["Guardian Consent", r.guardian_consent ? "Yes" : "No"],
            ["Public Profile Consent",
                r.profile_publish_consent ? "Yes" : "No"],
            ["Registration Status", r.registration_status],
            ["Identity Status", r.identity_status]
        ];

        showDialog("Registration Details", `
            ${fields.map(([label, value]) => `
                <p>
                    <strong>${esc(label)}:</strong>
                    ${esc(value ?? "—")}
                </p>
            `).join("")}
        `);
    }

    function normalizePhone(value) {
        return String(value || "")
            .replace(/\D/g, "")
            .replace(/^(91|0)([6-9]\d{9})$/, "$2");
    }

    function possibleMatches(r) {

        return players.filter(p => {

            const sameName =
                p.full_name.trim().toLowerCase() ===
                r.full_name.trim().toLowerCase();

            const phone = normalizePhone(p.phone);

            return sameName ||
                (phone && phone === normalizePhone(r.phone));
        });
    }

    function showLinkDialog(r) {

        const matches = possibleMatches(r);

        showDialog("Link Existing Player", `

            <p>${esc(r.full_name)} —
                ${esc(r.registration_code)}</p>

            <p>Verify the player's identity before linking.</p>

            <p>Possible matches: ${matches.length}</p>

            <select id="regExistingPlayer">

                <option value="">Select Existing Player</option>

                ${players.filter(p =>
                    p.player_status === "Active"
                ).map(p => `
                    <option value="${esc(p.id)}">
                        ${matches.includes(p) ? "MATCH — " : ""}
                        ${esc(p.full_name)}
                        (${esc(p.player_code)})
                        — ${esc(p.date_of_birth || "DOB unknown")}
                        — ${esc(p.phone || "No phone")}
                    </option>
                `).join("")}

            </select>

            <label>
                <input type="checkbox" id="regIdentityChecked">
                I have verified this player's identity.
            </label>

            <button type="button" id="regConfirmLink">
                Link & Confirm Registration
            </button>
        `);

        $("regConfirmLink").onclick = () => {

            const playerId =
                $("regExistingPlayer").value;

            if (!playerId ||
                !$("regIdentityChecked").checked) {

                toast("Select and verify the player.");
                return;
            }

            linkPlayer(r.id, playerId, $("regConfirmLink"));
        };
    }

    function showCreateDialog(r) {

        const matches = possibleMatches(r);

        if (matches.length) {

            toast("Possible duplicate found. Review existing players.");

            showLinkDialog(r);
            return;
        }

        showDialog("Create New Player", `

            <p>Player: ${esc(r.full_name)}</p>

            <p>A new permanent player ID will be generated.</p>

            ${r.played_before ? `
                <p>This player has played before.
                Check historical records before creating an ID.</p>
            ` : ""}

            <label>
                <input type="checkbox" id="regNewChecked">
                I have checked that this player does not
                already have a permanent ID.
            </label>

            <button type="button" id="regConfirmCreate">
                Create Player & Confirm
            </button>
        `);

        $("regConfirmCreate").onclick = () => {

            if (!$("regNewChecked").checked) {

                toast("Please verify the player first.");
                return;
            }

            linkPlayer(r.id, null, $("regConfirmCreate"));
        };
    }

    async function linkPlayer(registrationId, playerId, button) {

        requireAdmin();

        button.disabled = true;

        try {

            const { data, error } = await DB.rpc(
                "link_registration_player",
                {
                    p_registration_id: registrationId,
                    p_existing_player_id: playerId
                }
            );

            if (error) throw error;

            if (!data?.success)
                throw new Error("Unable to link player");

            if (!adminState.authorized ||
                adminState.currentModule !== "registrations")
                return;

            closeDialog();

            toast("Player linked: " + data.player_code);

            await openModule("registrations");

        } catch (error) {

            if (adminState.authorized &&
                adminState.currentModule === "registrations") {

                $("dialogError").textContent =
                    error.message || "Player linking failed";

                $("dialogError").hidden = false;
            }

        } finally {

            button.disabled = false;
        }
    }

    function exportCSV() {

        requireAdmin();

        if (!confirm(
            "Download registration data for the selected filters?"
        )) return;

        const headers = [
            "Registration ID",
            "Player ID",
            "Full Name",
            "Position",
            "Jersey Size",
            "Status"
        ];

        function csv(value) {

            let text = String(value ?? "");

            if (/^[\s]*[=+\-@]/.test(text) ||
                /^[\t\r\n]/.test(text)) {
                text = "'" + text;
            }

            return '"' + text.replace(/"/g, '""') + '"';
        }

        const rows = filteredRecords().map(r => [
            r.registration_code,
            playerCode(r),
            r.full_name,
            r.playing_position,
            r.jersey_size,
            r.registration_status
        ]);

        const content = [headers, ...rows]
            .map(row => row.map(csv).join(","))
            .join("\r\n");

        const blob = new Blob(
            ["\uFEFF", content],
            { type: "text/csv;charset=utf-8" }
        );

        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");

        a.href = url;
        a.download = "CSL-Registrations.csv";

        a.click();

        setTimeout(() =>
            URL.revokeObjectURL(url), 1000);
    }

    const style = document.createElement("style");

    style.textContent = `
        .reg-summary {
            display:grid;
            grid-template-columns:repeat(4,minmax(0,1fr));
            gap:12px;
            margin:16px 0;
        }

        .reg-stat,.reg-card {
            background:#15271c;
            border:1px solid #35483b;
            border-radius:12px;
            padding:18px;
        }

        .reg-stat {
            text-align:center;
        }

        .reg-stat strong {
            display:block;
            font-size:26px;
            color:#d5bd83;
        }

        .reg-grid {
            display:grid;
            grid-template-columns:
                repeat(auto-fit,minmax(min(100%,260px),1fr));
            gap:14px;
        }

        .reg-card {
            overflow-wrap:anywhere;
        }

        .reg-card h3,.reg-gold {
            color:#d5bd83;
        }

        .reg-card p {
            margin:7px 0;
            font-size:13px;
        }

        .reg-photo {
            width:90px;
            height:90px;
            object-fit:cover;
            border-radius:12px;
        }

        .reg-buttons {
            display:flex;
            flex-wrap:wrap;
            gap:8px;
            border-top:1px solid #35483b;
            padding-top:14px;
            margin-top:14px;
        }

        .reg-buttons button,
        #regRefresh,#regExport,
        #regConfirmLink,#regConfirmCreate {
            background:#1b3023;
            border:1px solid #35483b;
            color:#d5bd83;
            border-radius:8px;
            padding:10px;
            cursor:pointer;
        }

        .reg-buttons svg {
            width:15px;
            height:15px;
            vertical-align:middle;
        }

        #regExistingPlayer {
            width:100%;
            margin:12px 0;
        }

        @media(max-width:600px) {
            .reg-summary {
                grid-template-columns:repeat(2,1fr);
            }
        }
    `;

    document.head.appendChild(style);

    moduleHandlers.registrations = loadRegistrations;

})();

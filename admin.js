
"use strict";

/* =========================================
   CHOLAKKULAM SUPER LEAGUE
   ADMIN PANEL APPLICATION
========================================= */

const DB = window.cslDB;

const $ = id => document.getElementById(id);

const adminState = {
    user: null,
    authorized: false,
    seasons: [],
    seasonId: null,
    currentModule: null,
    authVersion: 0,
    toastTimer: null
};

const moduleTitles = {
    seasons: "Manage Seasons",
    teams: "Manage Teams",
    players: "Manage Players",
    registrations: "Registrations",
    auction: "Manage Auction",
    wallet: "Team Budget",
    fixtures: "Fixtures",
    matches: "Match Entry",
    standings: "Points Table",
    statistics: "Player Statistics",
    cards: "Player Cards",
    import: "Excel Upload",
    awards: "Manage Awards",
    gallery: "Gallery",
    news: "News",
    committee: "Committee",
    settings: "Settings",
    export: "Export Data",
    backup: "Backup & Restore"
};


/* COMMON HELPERS */

function esc(value) {

    return String(value ?? "").replace(
        /[&<>"']/g,
        char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]
    );
}

function icon(name) {
    return `<i data-lucide="${esc(name)}"></i>`;
}

function refreshIcons() {
    window.lucide?.createIcons();
}

function toast(message) {

    clearTimeout(adminState.toastTimer);

    $("adminToast").textContent = message;
    $("adminToast").hidden = false;

    adminState.toastTimer = setTimeout(() => {
        $("adminToast").hidden = true;
    }, 3500);
}

function loginError(message = "") {

    $("loginError").textContent = message;
    $("loginError").hidden = !message;
}

function setLoginBusy(busy) {

    $("loginButton").disabled = busy;
    $("loginEmail").disabled = busy;
    $("loginPassword").disabled = busy;

    $("loginButton").innerHTML = busy
        ? `${icon("loader-circle")} Signing in...`
        : `${icon("lock")} Secure Login`;

    refreshIcons();
}


/* PAGE VISIBILITY */

function showPage(page) {

    const pages = [
        "authLoading",
        "loginPage",
        "accessDenied",
        "adminDashboard",
        "adminModule"
    ];

    pages.forEach(id => {
        $(id).hidden = id !== page;
    });

    $("logoutButton").hidden =
        !adminState.authorized;

    window.scrollTo(0, 0);

    refreshIcons();
}

function clearAdminData() {

    adminState.user = null;
    adminState.authorized = false;
    adminState.seasons = [];
    adminState.seasonId = null;
    adminState.currentModule = null;

    $("adminEmail").textContent = "";

    $("moduleContent").innerHTML = "";
    $("moduleActions").innerHTML = "";
    $("moduleFilters").innerHTML = "";
    $("dialogContent").innerHTML = "";

    $("adminSeasonSelect").innerHTML =
        '<option value="">Select Season</option>';

    [
        "totalSeasons",
        "totalTeams",
        "totalPlayers",
        "totalRegistrations"
    ].forEach(id => {
        $(id).textContent = "—";
    });

    if ($("adminDialog").open) {
        $("adminDialog").close();
    }

    clearTimeout(adminState.toastTimer);
    $("adminToast").hidden = true;
}


/* ADMIN PERMISSION CHECK */

async function verifyAdmin() {

    const { data, error } =
        await DB.rpc("is_admin");

    if (error) {
        throw error;
    }

    return data === true;
}


/* AUTHENTICATION SESSION */

async function checkSession() {

    const version = ++adminState.authVersion;

    clearAdminData();

    showPage("authLoading");

    try {

        if (!DB) {
            throw new Error(
                "Database connection unavailable"
            );
        }

        const {
            data: { session },
            error: sessionError
        } = await DB.auth.getSession();

        if (sessionError) throw sessionError;

        if (version !== adminState.authVersion) {
            return;
        }

        if (!session) {

            showPage("loginPage");
            return;
        }

        const {
            data: { user },
            error: userError
        } = await DB.auth.getUser();

        if (userError) throw userError;

        if (version !== adminState.authVersion) {
            return;
        }

        if (!user) {

            showPage("loginPage");
            return;
        }

        const allowed = await verifyAdmin();

        if (version !== adminState.authVersion) {
            return;
        }

        if (!allowed) {

            clearAdminData();
            showPage("accessDenied");
            return;
        }

        adminState.user = user;
        adminState.authorized = true;

        $("adminEmail").textContent =
            user.email || "Administrator";

        showPage("adminDashboard");

        await loadDashboard(version);

    } catch (error) {

        if (version !== adminState.authVersion) {
            return;
        }

        console.error("Authentication error:", error);

        clearAdminData();

        showPage("loginPage");

        loginError(
            "Unable to verify administrator access. " +
            "Please try again."
        );
    }
}


/* SECURE LOGIN */

async function handleLogin(event) {

    event.preventDefault();

    loginError();

    const email =
        $("loginEmail").value.trim();

    const password =
        $("loginPassword").value;

    if (!email || !password) {

        loginError(
            "Please enter your email and password."
        );

        return;
    }

    setLoginBusy(true);

    try {

        if (!DB) {
            throw new Error(
                "Database connection unavailable"
            );
        }

        const { error } =
            await DB.auth.signInWithPassword({
                email,
                password
            });

        if (error) throw error;

        $("loginPassword").value = "";

        await checkSession();

    } catch (error) {

        console.error("Login failed:", error.message);

        showPage("loginPage");

        loginError(
            "Login failed. Check your email, " +
            "password and internet connection."
        );

    } finally {

        $("loginPassword").value = "";

        setLoginBusy(false);
    }
}


/* SECURE LOGOUT */

async function logout() {

    ++adminState.authVersion;

    clearAdminData();

    showPage("authLoading");

    try {

        const { error } =
            await DB.auth.signOut({
                scope: "local"
            });

        if (error) throw error;

        $("loginForm").reset();

        loginError();

        showPage("loginPage");

        toast("Logged out successfully.");

    } catch (error) {

        console.error("Logout error:", error);

        showPage("loginPage");

        loginError(
            "Logout could not be confirmed. " +
            "Please reload and try again."
        );
    }
}


/* PASSWORD VISIBILITY */

function togglePassword() {

    const input = $("loginPassword");

    const visible =
        input.type === "password";

    input.type =
        visible ? "text" : "password";

    $("togglePassword").innerHTML =
        icon(visible ? "eye-off" : "eye");

    $("togglePassword").setAttribute(
        "aria-label",
        visible ? "Hide password" : "Show password"
    );

    refreshIcons();
}


/* ADMIN DATABASE HELPERS */

function requireAdmin() {

    if (!adminState.authorized) {

        throw new Error(
            "Administrator access required"
        );
    }
}

async function getRecords(
    table,
    options = {}
) {

    requireAdmin();

    let request = DB
        .from(table)
        .select(options.columns || "*");

    if (options.season) {

        if (!adminState.seasonId) {
            return [];
        }

        request = request.eq(
            "season_id",
            adminState.seasonId
        );
    }

    if (options.filters) {

        for (const [key, value] of Object.entries(
            options.filters
        )) {

            request = request.eq(key, value);
        }
    }

    if (options.order) {

        request = request.order(
            options.order,
            {
                ascending:
                    options.ascending !== false
            }
        );
    }

    const { data, error } = await request;

    if (error) throw error;

    return data || [];
}

async function getCount(
    table,
    seasonFilter = false
) {

    requireAdmin();

    let request = DB
        .from(table)
        .select("id", {
            count: "exact",
            head: true
        });

    if (seasonFilter) {

        if (!adminState.seasonId) {
            return 0;
        }

        request = request.eq(
            "season_id",
            adminState.seasonId
        );
    }

    const { count, error } = await request;

    if (error) throw error;

    return count ?? 0;
}


/* SEASON SELECTOR */

async function loadAdminSeasons(
    version = adminState.authVersion
) {

    const seasons = await getRecords(
        "seasons",
        {
            order: "season_number",
            ascending: false
        }
    );

    if (
        version !== adminState.authVersion ||
        !adminState.authorized
    ) {
        return;
    }

    adminState.seasons = seasons;

    const selected =
        seasons.find(s =>
            String(s.id) ===
            String(adminState.seasonId)
        )
        || seasons.find(s =>
            s.season_number ===
            window.CSL_CONFIG?.defaultSeason
        )
        || seasons[0];

    adminState.seasonId =
        selected?.id ?? null;

    $("adminSeasonSelect").innerHTML =
        seasons.length
        ? seasons.map(s => `
            <option value="${esc(s.id)}"
                ${String(s.id) ===
                    String(adminState.seasonId)
                    ? "selected" : ""}>
                ${esc(s.season_name)}
            </option>
        `).join("")
        : '<option value="">No seasons available</option>';
}


/* DASHBOARD STATISTICS */

async function loadDashboardStats(
    version = adminState.authVersion
) {

    const selectedSeason =
        adminState.seasonId;

    const results = await Promise.allSettled([

        getCount("seasons"),

        getCount("teams"),

        getCount("players"),

        getCount("registrations", true)

    ]);

    if (
        version !== adminState.authVersion ||
        !adminState.authorized ||
        selectedSeason !== adminState.seasonId
    ) {
        return;
    }

    const ids = [
        "totalSeasons",
        "totalTeams",
        "totalPlayers",
        "totalRegistrations"
    ];

    results.forEach((result, index) => {

        $(ids[index]).textContent =
            result.status === "fulfilled"
            ? Number(result.value)
                .toLocaleString("en-IN")
            : "—";

        if (result.status === "rejected") {

            console.error(
                ids[index],
                result.reason
            );
        }
    });
}

async function loadDashboard(
    version = adminState.authVersion
) {

    requireAdmin();

    try {

        await loadAdminSeasons(version);

        if (
            version !== adminState.authVersion ||
            !adminState.authorized
        ) {
            return;
        }

        await loadDashboardStats(version);

    } catch (error) {

        console.error("Dashboard error:", error);

        if (
            version === adminState.authVersion &&
            adminState.authorized
        ) {

            toast(
                "Dashboard data could not be loaded."
            );
        }
    }
}


/* SEASON CHANGE */

async function changeSeason(event) {

    if (!adminState.authorized) return;

    adminState.seasonId =
        event.target.value || null;

    await loadDashboardStats();
}


/* MANAGEMENT MODULES */

const moduleHandlers = {};

function comingSoon(module) {

    return `
        <div class="coming-soon">

            ${icon("construction")}

            <h3>${esc(moduleTitles[module])}</h3>

            <p>
                This management module will be
                enabled in the next development steps.
            </p>

        </div>
    `;
}

async function openModule(module) {

    if (!adminState.authorized) return;

    if (!Object.hasOwn(moduleTitles, module)) {
        return;
    }

    const version = adminState.authVersion;

    adminState.currentModule = module;

    $("moduleTitle").textContent =
        moduleTitles[module];

    $("moduleActions").innerHTML = "";
    $("moduleFilters").innerHTML = "";
    $("moduleContent").innerHTML = "";

    $("moduleLoading").hidden = false;

    showPage("adminModule");

    try {

        const allowed = await verifyAdmin();

        if (
            version !== adminState.authVersion ||
            adminState.currentModule !== module
        ) {
            return;
        }

        if (!allowed) {

            clearAdminData();

            showPage("accessDenied");

            return;
        }

        if (moduleHandlers[module]) {

            await moduleHandlers[module]();

        } else {

            $("moduleContent").innerHTML =
                comingSoon(module);
        }

    } catch (error) {

        console.error("Module error:", error);

        if (
            version !== adminState.authVersion ||
            adminState.currentModule !== module
        ) {
            return;
        }

        $("moduleContent").innerHTML = `
            <div class="error-state">

                ${icon("alert-circle")}

                <h3>Unable to Load Module</h3>

                <p>
                    Please check your administrator
                    permissions and try again.
                </p>

            </div>
        `;

    } finally {

        if (
            version === adminState.authVersion &&
            adminState.currentModule === module
        ) {

            $("moduleLoading").hidden = true;

            refreshIcons();
        }
    }
}


/* BACK TO DASHBOARD */

async function backToDashboard() {

    if (!adminState.authorized) return;

    adminState.currentModule = null;

    $("moduleContent").innerHTML = "";
    $("moduleActions").innerHTML = "";
    $("moduleFilters").innerHTML = "";

    $("moduleLoading").hidden = true;

    showPage("adminDashboard");

    await loadDashboard();
}


/* ADD / EDIT DIALOG */

function closeDialog() {

    if ($("adminDialog").open) {

        $("adminDialog").close();
    }

    $("dialogContent").innerHTML = "";

    $("dialogError").textContent = "";
    $("dialogError").hidden = true;
}


/* EVENT HANDLERS */

function setupEvents() {

    $("loginForm").addEventListener(
        "submit",
        handleLogin
    );

    $("togglePassword").addEventListener(
        "click",
        togglePassword
    );

    $("logoutButton").addEventListener(
        "click",
        logout
    );

    $("deniedLogout").addEventListener(
        "click",
        logout
    );

    $("adminSeasonSelect").addEventListener(
        "change",
        changeSeason
    );

    $("adminBack").addEventListener(
        "click",
        backToDashboard
    );

    $("dialogClose").addEventListener(
        "click",
        closeDialog
    );

    $("dialogCancel").addEventListener(
        "click",
        closeDialog
    );

    $("recordForm").addEventListener(
        "submit",
        event => {

            event.preventDefault();
        }
    );

    document
        .querySelectorAll("[data-module]")
        .forEach(button => {

            button.addEventListener(
                "click",
                () => openModule(
                    button.dataset.module
                )
            );
        });
}


/* AUTHENTICATION STATE MONITOR */

function setupAuthMonitor() {

    DB.auth.onAuthStateChange(
        (event, session) => {

            if (
                event === "SIGNED_OUT" ||
                !session
            ) {

                ++adminState.authVersion;

                clearAdminData();

                showPage("loginPage");
            }
        }
    );
}


/* APPLICATION START */

async function initAdmin() {

    refreshIcons();

    setupEvents();

    if (!DB) {

        showPage("loginPage");

        loginError(
            "Supabase connection is unavailable. " +
            "Please check config.js."
        );

        return;
    }

    setupAuthMonitor();

    await checkSession();
}

document.addEventListener(
    "DOMContentLoaded",
    initAdmin
);

<#--
  MediLink login layout. Desktop: Venous hero with the pulse map on the left, the form on the right.
  Phone: the form, with the map as a short animated strip on top.
  Sections a page can fill: header, subtitle, show-username, form, socialProviders, info.
  Role theme: the client the person came from picks the palette and copy (ROLE-SIGNUP-SPEC.md, "Role themes").
  medilink-hospital -> hospital (teal), medilink-pharmacy -> pharmacy (green), anything else -> donor (plum).
  Other templates read it as layout.mlRole and use the ml.<key>.<role> messages through layout.roleMsg.
-->
<#assign mlClientId = (client.clientId)!''>
<#if mlClientId == 'medilink-hospital'>
    <#assign mlRole = 'hospital'>
<#elseif mlClientId == 'medilink-pharmacy'>
    <#assign mlRole = 'pharmacy'>
<#else>
    <#assign mlRole = 'donor'>
</#if>
<#assign mlRoleColors = {
    'donor':    {'hero': '#2A0714', 'glow': '#FF375F'},
    'hospital': {'hero': '#062A2E', 'glow': '#30C7C0'},
    'pharmacy': {'hero': '#08261A', 'glow': '#34C77B'}
}>
<#-- Message for the current role: "<key>.<role>" for hospital and pharmacy, "<key>" (the donor copy) otherwise. -->
<#function roleMsg key>
    <#if mlRole == 'donor'><#return msg(key)></#if>
    <#return msg(key + "." + mlRole)>
</#function>

<#macro registrationLayout bodyClass="" displayInfo=false displayMessage=true displayRequiredFields=false>
<!DOCTYPE html>
<html lang="en" class="${properties.kcHtmlClass!}" data-role="${mlRole}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="robots" content="noindex, nofollow">
    <meta name="color-scheme" content="light dark">
    <meta name="theme-color" content="${mlRoleColors[mlRole].hero}">
    <title>${msg("loginTitle",(realm.displayName!'MediLink'))}</title>
    <link rel="icon" type="image/svg+xml" href="${url.resourcesPath}/img/favicon.svg">
    <link rel="preload" href="${url.resourcesPath}/fonts/inter-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
    <#if properties.styles?has_content>
        <#list properties.styles?split(' ') as style>
            <link href="${url.resourcesPath}/${style}" rel="stylesheet">
        </#list>
    </#if>
    <script type="importmap">
        { "imports": { "rfc4648": "${url.resourcesCommonPath}/vendor/rfc4648/rfc4648.js" } }
    </script>
    <#if scripts??>
        <#list scripts as script>
            <script src="${script}" type="text/javascript"></script>
        </#list>
    </#if>
    <script type="module">
        import { startSessionPolling } from "${url.resourcesPath}/js/authChecker.js";
        startSessionPolling("${url.ssoLoginInOtherTabsUrl?no_esc}");
    </script>
    <script src="${url.resourcesPath}/js/pulse.js" defer></script>
    <script src="${url.resourcesPath}/js/forms.js" defer></script>
</head>

<body class="${properties.kcBodyClass!} ${bodyClass}">
<div class="${properties.kcLoginClass!}">

    <aside class="ml-hero" aria-label="MediLink">
        <canvas class="ml-pulse" data-pulse-map="theme" data-pulse-glow="${mlRoleColors[mlRole].glow}" aria-hidden="true"></canvas>
        <#-- The logo goes back to the app's welcome page (the client's base URL: rootUrl + baseUrl). -->
        <#assign mlHome = (client?? && client.baseUrl?has_content)?then(client.baseUrl, "")>
        <#if mlHome?has_content><a class="ml-brand" href="${mlHome}" aria-label="${msg("ml.backToWelcome")}"><#else><div class="ml-brand"></#if>
            <svg class="ml-drop" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 2.5S5 10.3 5 15.2A7 7 0 0 0 19 15.2C19 10.3 12 2.5 12 2.5z" fill="currentColor"/>
                <path d="M9.2 15.6a3 3 0 0 0 2.4 2.9" stroke="#fff" stroke-opacity=".7" stroke-width="1.6" stroke-linecap="round" fill="none"/>
            </svg>
            <span>MediLink</span>
        <#if mlHome?has_content></a><#else></div></#if>
        <div class="ml-hero-copy">
            <p class="ml-hero-title">${roleMsg("ml.heroTitle")}</p>
            <p class="ml-hero-sub">${roleMsg("ml.heroSub")}</p>
            <ul class="ml-legend">
                <li><span class="ml-legend-dot ml-legend-hospital" aria-hidden="true"></span>${msg("ml.legendHospital")}</li>
                <li><span class="ml-legend-dot ml-legend-donor" aria-hidden="true"></span>${msg("ml.legendDonor")}</li>
            </ul>
        </div>
    </aside>

    <main class="ml-main">
        <div class="${properties.kcFormCardClass!}">
            <header class="${properties.kcFormHeaderClass!}">
                <#if !(auth?has_content && auth.showUsername() && !auth.showResetCredentials())>
                    <h1 id="kc-page-title" class="ml-title"><#nested "header"></h1>
                    <#assign mlSubtitle><#nested "subtitle"></#assign>
                    <#if mlSubtitle?markup_string?trim?has_content>
                        <p class="ml-subtitle">${mlSubtitle}</p>
                    </#if>
                <#else>
                    <h1 id="kc-page-title" class="ml-title"><#nested "header"></h1>
                    <#nested "show-username">
                    <div id="kc-username" class="ml-account">
                        <span class="ml-account-avatar" aria-hidden="true">${(auth.attemptedUsername!'?')?substring(0,1)?upper_case}</span>
                        <label id="kc-attempted-username" class="ml-account-name">${auth.attemptedUsername}</label>
                        <a id="reset-login" class="ml-link ml-account-switch" href="${url.loginRestartFlowUrl}">${msg("restartLoginTooltip")}</a>
                    </div>
                </#if>
            </header>

            <div id="kc-content">
                <div id="kc-content-wrapper">
                    <#-- App-initiated actions should not see warning messages about the need to complete the action during login. -->
                    <#if displayMessage && message?has_content && (message.type != 'warning' || !isAppInitiatedAction??)>
                        <div class="${properties.kcAlertClass!} ml-alert-${message.type}" role="<#if message.type = 'error'>alert<#else>status</#if>">
                            <span class="ml-icon <#if message.type = 'success'>ml-icon-check<#elseif message.type = 'info'>ml-icon-info<#else>ml-icon-alert</#if>" aria-hidden="true"></span>
                            <span class="${properties.kcAlertTitleClass!}">${kcSanitize(message.summary)?no_esc}</span>
                        </div>
                    </#if>

                    <#nested "form">

                    <#if auth?has_content && auth.showTryAnotherWayLink()>
                        <form id="kc-select-try-another-way-form" action="${url.loginAction}" method="post" class="ml-try-another">
                            <input type="hidden" name="tryAnotherWay" value="on"/>
                            <button type="submit" class="ml-link-button" id="try-another-way">${msg("doTryAnotherWay")}</button>
                        </form>
                    </#if>

                    <#nested "socialProviders">

                    <#if displayInfo>
                        <div id="kc-info" class="${properties.kcSignUpClass!}">
                            <div id="kc-info-wrapper" class="${properties.kcInfoAreaWrapperClass!}">
                                <#nested "info">
                            </div>
                        </div>
                    </#if>
                </div>
            </div>
        </div>
    </main>
</div>
</body>
</html>
</#macro>

<#import "template.ftl" as layout>
<#assign userError = messagesPerField.existsError('username')>
<@layout.registrationLayout displayInfo=false displayMessage=!userError; section>
    <#if section = "header">
        ${msg("emailForgotTitle")}
    <#elseif section = "subtitle">
        ${msg("ml.resetSub")}
    <#elseif section = "form">
        <form id="kc-reset-password-form" class="ml-form" action="${url.loginAction}" method="post" novalidate>
            <div class="ml-field<#if userError> ml-field-invalid</#if>">
                <label for="username" class="ml-label"><#if !realm.loginWithEmailAllowed>${msg("username")}<#elseif !realm.registrationEmailAsUsername>${msg("usernameOrEmail")}<#else>${msg("email")}</#if></label>
                <input type="text" id="username" name="username" class="ml-input" autofocus autocomplete="username" autocapitalize="none" spellcheck="false" dir="ltr"
                       value="${(auth.attemptedUsername!'')}"
                       <#if userError>aria-invalid="true" aria-describedby="input-error-username"</#if>/>
                <#if userError>
                    <p id="input-error-username" class="ml-error" aria-live="polite">${kcSanitize(messagesPerField.get('username'))?no_esc}</p>
                </#if>
            </div>

            <div id="kc-form-buttons" class="ml-actions">
                <input class="ml-btn ml-btn-primary ml-btn-block" type="submit" value="${msg("ml.resetSend")}"/>
            </div>

            <p id="kc-form-options" class="ml-switch">
                <a class="ml-link" href="${url.loginUrl}">${msg("backToLogin")}</a>
            </p>
        </form>
    </#if>
</@layout.registrationLayout>

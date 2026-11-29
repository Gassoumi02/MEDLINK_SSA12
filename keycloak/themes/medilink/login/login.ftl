<#import "template.ftl" as layout>
<#assign credError = messagesPerField.existsError('username','password')>
<@layout.registrationLayout displayMessage=!credError displayInfo=realm.password && realm.registrationAllowed && !registrationDisabled??; section>
    <#if section = "header">
        ${msg("loginAccountTitle")}
    <#elseif section = "subtitle">
        ${msg("ml.loginSub")}
    <#elseif section = "form">
        <div id="kc-form">
          <div id="kc-form-wrapper">
            <#if realm.password>
                <form id="kc-form-login" class="ml-form" onsubmit="login.disabled = true; return true;" action="${url.loginAction}" method="post" novalidate>
                    <#if !usernameHidden??>
                        <div class="ml-field<#if credError> ml-field-invalid</#if>">
                            <label for="username" class="ml-label"><#if !realm.loginWithEmailAllowed>${msg("username")}<#elseif !realm.registrationEmailAsUsername>${msg("usernameOrEmail")}<#else>${msg("email")}</#if></label>
                            <input tabindex="0" id="username" class="ml-input" name="username" value="${(login.username!'')}" type="text"
                                   autofocus autocomplete="username" autocapitalize="none" spellcheck="false" dir="ltr"
                                   <#if credError>aria-invalid="true" aria-describedby="input-error"</#if>
                            />
                        </div>
                    </#if>

                    <div class="ml-field<#if credError> ml-field-invalid</#if>">
                        <label for="password" class="ml-label">${msg("password")}</label>
                        <div class="ml-input-group" dir="ltr">
                            <input tabindex="0" id="password" class="ml-input" name="password" type="password" autocomplete="current-password"
                                   <#if credError>aria-invalid="true" aria-describedby="input-error"</#if>
                            />
                            <button class="ml-reveal" type="button" aria-label="${msg("showPassword")}" aria-controls="password" data-password-toggle
                                    data-icon-show="${properties.kcFormPasswordVisibilityIconShow!}" data-icon-hide="${properties.kcFormPasswordVisibilityIconHide!}"
                                    data-label-show="${msg('showPassword')}" data-label-hide="${msg('hidePassword')}">
                                <i class="${properties.kcFormPasswordVisibilityIconShow!}" aria-hidden="true"></i>
                            </button>
                        </div>
                        <#if credError>
                            <p id="input-error" class="ml-error" aria-live="polite">${kcSanitize(messagesPerField.getFirstError('username','password'))?no_esc}</p>
                        </#if>
                    </div>

                    <div class="ml-options">
                        <#if realm.rememberMe && !usernameHidden??>
                            <label class="ml-checkbox" for="rememberMe">
                                <input tabindex="0" id="rememberMe" name="rememberMe" type="checkbox" class="ml-check" <#if login.rememberMe??>checked</#if>>
                                <span>${msg("rememberMe")}</span>
                            </label>
                        <#else>
                            <span></span>
                        </#if>
                        <#if realm.resetPasswordAllowed>
                            <a tabindex="0" class="ml-link" href="${url.loginResetCredentialsUrl}">${msg("doForgotPassword")}</a>
                        </#if>
                    </div>

                    <div id="kc-form-buttons" class="ml-actions">
                        <input type="hidden" id="id-hidden-input" name="credentialId" <#if auth.selectedCredential?has_content>value="${auth.selectedCredential}"</#if>/>
                        <input tabindex="0" class="ml-btn ml-btn-primary ml-btn-block" name="login" id="kc-login" type="submit" value="${msg("doLogIn")}"/>
                    </div>
                </form>
            </#if>
          </div>
        </div>
        <script type="module" src="${url.resourcesPath}/js/passwordVisibility.js"></script>
    <#elseif section = "info">
        <#if realm.password && realm.registrationAllowed && !registrationDisabled??>
            <div id="kc-registration-container">
                <div id="kc-registration" class="ml-register-cta">
                    <span class="ml-muted">${msg("noAccount")}</span>
                    <a tabindex="0" class="ml-btn ml-btn-secondary ml-btn-block" href="${url.registrationUrl}">${layout.roleMsg("doRegister")}</a>
                </div>
            </div>
        </#if>
        <p class="ml-footnote">${layout.roleMsg("ml.footnote")}</p>
    <#elseif section = "socialProviders">
        <#if realm.password && social?? && social.providers?has_content>
            <div id="kc-social-providers" class="ml-social-section">
                <p class="ml-divider"><span>${msg("identity-provider-login-label")}</span></p>
                <ul class="ml-social">
                    <#list social.providers as p>
                        <li><a id="social-${p.alias}" class="ml-btn ml-btn-secondary ml-btn-block" href="${p.loginUrl}">${p.displayName!}</a></li>
                    </#list>
                </ul>
            </div>
        </#if>
    </#if>
</@layout.registrationLayout>

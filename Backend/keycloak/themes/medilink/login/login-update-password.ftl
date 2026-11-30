<#import "template.ftl" as layout>
<@layout.registrationLayout displayMessage=!messagesPerField.existsError('password','password-confirm'); section>
    <#if section = "header">
        ${msg("updatePasswordTitle")}
    <#elseif section = "subtitle">
        ${msg("ml.updateSub")}
    <#elseif section = "form">
        <form id="kc-passwd-update-form" class="ml-form" action="${url.loginAction}" method="post" novalidate
              data-msg-required="${msg('ml.clientHintRequired')}"
              data-msg-short="${msg('ml.clientHintPasswordShort')}"
              data-msg-match="${msg('ml.clientHintPasswordMatch')}">
            <#assign newError = messagesPerField.existsError('password')>
            <div class="ml-field<#if newError> ml-field-invalid</#if>" data-field="password-new">
                <label for="password-new" class="ml-label">${msg("passwordNew")}</label>
                <div class="ml-input-group" dir="ltr">
                    <input type="password" id="password-new" name="password-new" class="ml-input" autofocus autocomplete="new-password" required
                           <#if newError>aria-invalid="true"</#if> aria-describedby="<#if newError>input-error-password<#else>hint-password-new</#if>"
                           data-validate="password"/>
                    <button class="ml-reveal" type="button" aria-label="${msg('showPassword')}" aria-controls="password-new" data-password-toggle
                            data-icon-show="${properties.kcFormPasswordVisibilityIconShow!}" data-icon-hide="${properties.kcFormPasswordVisibilityIconHide!}"
                            data-label-show="${msg('showPassword')}" data-label-hide="${msg('hidePassword')}">
                        <i class="${properties.kcFormPasswordVisibilityIconShow!}" aria-hidden="true"></i>
                    </button>
                </div>
                <#if newError>
                    <p id="input-error-password" class="ml-error" aria-live="polite">${kcSanitize(messagesPerField.get('password'))?no_esc}</p>
                <#else>
                    <p id="hint-password-new" class="ml-hint">${msg("ml.hintPassword")}</p>
                </#if>
            </div>

            <#assign confirmError = messagesPerField.existsError('password-confirm')>
            <div class="ml-field<#if confirmError> ml-field-invalid</#if>" data-field="password-confirm">
                <label for="password-confirm" class="ml-label">${msg("passwordConfirm")}</label>
                <div class="ml-input-group" dir="ltr">
                    <input type="password" id="password-confirm" name="password-confirm" class="ml-input" autocomplete="new-password" required
                           <#if confirmError>aria-invalid="true"</#if> aria-describedby="<#if confirmError>input-error-password-confirm<#else>hint-password-confirm</#if>"
                           data-validate="password-confirm" data-match="password-new"/>
                    <button class="ml-reveal" type="button" aria-label="${msg('showPassword')}" aria-controls="password-confirm" data-password-toggle
                            data-icon-show="${properties.kcFormPasswordVisibilityIconShow!}" data-icon-hide="${properties.kcFormPasswordVisibilityIconHide!}"
                            data-label-show="${msg('showPassword')}" data-label-hide="${msg('hidePassword')}">
                        <i class="${properties.kcFormPasswordVisibilityIconShow!}" aria-hidden="true"></i>
                    </button>
                </div>
                <#if confirmError>
                    <p id="input-error-password-confirm" class="ml-error" aria-live="polite">${kcSanitize(messagesPerField.get('password-confirm'))?no_esc}</p>
                <#else>
                    <p id="hint-password-confirm" class="ml-hint">${msg("ml.hintPasswordConfirm")}</p>
                </#if>
            </div>

            <div class="ml-options">
                <label class="ml-checkbox" for="logout-sessions">
                    <input type="checkbox" id="logout-sessions" name="logout-sessions" value="on" class="ml-check" checked>
                    <span>${msg("logoutOtherSessions")}</span>
                </label>
            </div>

            <div id="kc-form-buttons" class="ml-actions">
                <input class="ml-btn ml-btn-primary ml-btn-block" type="submit" value="${msg("ml.updateSave")}"/>
                <#if isAppInitiatedAction??>
                    <button class="ml-btn ml-btn-secondary ml-btn-block" type="submit" name="cancel-aia" value="true" formnovalidate data-skip-validation>${msg("doCancel")}</button>
                </#if>
            </div>
        </form>
        <script type="module" src="${url.resourcesPath}/js/passwordVisibility.js"></script>
    </#if>
</@layout.registrationLayout>

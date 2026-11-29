<#import "template.ftl" as layout>
<#import "register-commons.ftl" as registerCommons>
<#-- Index the user-profile attributes by name so we can lay them out in our own order. -->
<#assign attrs = {}>
<#list profile.attributes as a><#assign attrs = attrs + {a.name: a}></#list>
<#assign known = ["firstName", "lastName", "email", "username"]>

<#macro textField name label type="text" autocomplete="" hint="" extraClass="" inputmode="">
    <#assign attr = attrs[name]>
    <#assign hasError = messagesPerField.existsError(name)>
    <div class="ml-field ${extraClass}<#if hasError> ml-field-invalid</#if>" data-field="${name}">
        <label for="${name}" class="ml-label">${label}</label>
        <input type="${type}" id="${name}" name="${name}" value="${(attr.value!'')}" class="ml-input"
               <#if autocomplete?has_content>autocomplete="${autocomplete}"</#if>
               <#if inputmode?has_content>inputmode="${inputmode}"</#if>
               <#if type = "email" || name = "username">autocapitalize="none" spellcheck="false" dir="ltr"</#if>
               <#if attr.readOnly>disabled</#if>
               <#if attr.required>required aria-required="true"</#if>
               <#if hasError>aria-invalid="true"</#if>
               aria-describedby="<#if hasError>input-error-${name}<#elseif hint?has_content>hint-${name}</#if>"
               data-validate="${name}"
        />
        <#if hasError>
            <p id="input-error-${name}" class="ml-error" aria-live="polite">${kcSanitize(messagesPerField.get(name))?no_esc}</p>
        <#elseif hint?has_content>
            <p id="hint-${name}" class="ml-hint">${hint}</p>
        </#if>
    </div>
</#macro>

<#macro passwordField name label hint errorKeys>
    <#assign hasError = messagesPerField.existsError(name)>
    <div class="ml-field<#if hasError> ml-field-invalid</#if>" data-field="${name}">
        <label for="${name}" class="ml-label">${label}</label>
        <div class="ml-input-group" dir="ltr">
            <input type="password" id="${name}" name="${name}" class="ml-input" autocomplete="new-password" required aria-required="true"
                   <#if hasError>aria-invalid="true"</#if>
                   aria-describedby="<#if hasError>input-error-${name}<#else>hint-${name}</#if>"
                   data-validate="${name}"
            />
            <button class="ml-reveal" type="button" aria-label="${msg('showPassword')}" aria-controls="${name}" data-password-toggle
                    data-icon-show="${properties.kcFormPasswordVisibilityIconShow!}" data-icon-hide="${properties.kcFormPasswordVisibilityIconHide!}"
                    data-label-show="${msg('showPassword')}" data-label-hide="${msg('hidePassword')}">
                <i class="${properties.kcFormPasswordVisibilityIconShow!}" aria-hidden="true"></i>
            </button>
        </div>
        <#if hasError>
            <p id="input-error-${name}" class="ml-error" aria-live="polite">${kcSanitize(messagesPerField.get(name))?no_esc}</p>
        <#else>
            <p id="hint-${name}" class="ml-hint">${hint}</p>
        </#if>
    </div>
</#macro>

<@layout.registrationLayout displayMessage=messagesPerField.exists('global'); section>
    <#if section = "header">
        <#if messageHeader??>${kcSanitize(msg("${messageHeader}"))?no_esc}<#else>${layout.roleMsg("registerTitle")}</#if>
    <#elseif section = "subtitle">
        ${layout.roleMsg("ml.registerSub")}
    <#elseif section = "form">
        <form id="kc-register-form" class="ml-form" action="${url.registrationAction}" method="post" novalidate
              data-msg-required="${msg('ml.clientHintRequired')}"
              data-msg-email="${msg('ml.clientHintEmail')}"
              data-msg-short="${msg('ml.clientHintPasswordShort')}"
              data-msg-match="${msg('ml.clientHintPasswordMatch')}">

            <#if attrs.firstName?? || attrs.lastName??>
                <div class="ml-row">
                    <#if attrs.firstName??><@textField name="firstName" label=msg("firstName") autocomplete="given-name" /></#if>
                    <#if attrs.lastName??><@textField name="lastName" label=msg("lastName") autocomplete="family-name" /></#if>
                </div>
            </#if>

            <#if attrs.email??>
                <@textField name="email" label=msg("email") type="email" autocomplete="email" inputmode="email" hint=layout.roleMsg("ml.hintEmail") />
            </#if>

            <#if attrs.username?? && !realm.registrationEmailAsUsername>
                <@textField name="username" label=msg("username") autocomplete="username" hint=msg("ml.hintUsername") />
            </#if>

            <#-- Any extra attribute an admin adds to the user profile still gets a plain field. -->
            <#list profile.attributes as a>
                <#if !known?seq_contains(a.name)>
                    <@textField name=a.name label=advancedMsg(a.displayName!a.name) />
                </#if>
            </#list>

            <#if passwordRequired??>
                <@passwordField name="password" label=msg("password") hint=msg("ml.hintPassword") errorKeys="password" />
                <@passwordField name="password-confirm" label=msg("passwordConfirm") hint=msg("ml.hintPasswordConfirm") errorKeys="password-confirm" />
            </#if>

            <@registerCommons.termsAcceptance/>

            <#if recaptchaRequired?? && (recaptchaVisible!false)>
                <div class="ml-field">
                    <div class="g-recaptcha" data-size="compact" data-sitekey="${recaptchaSiteKey}" data-action="${recaptchaAction}"></div>
                </div>
            </#if>

            <#if layout.mlRole != 'donor'>
                <p class="ml-note" id="ml-review-note">
                    <span class="ml-icon ml-icon-info" aria-hidden="true"></span>
                    <span>${msg("ml.reviewNote")}</span>
                </p>
            </#if>

            <div id="kc-form-buttons" class="ml-actions">
                <#if recaptchaRequired?? && !(recaptchaVisible!false)>
                    <script>
                        function onSubmitRecaptcha(token) { document.getElementById("kc-register-form").requestSubmit(); }
                    </script>
                    <button class="ml-btn ml-btn-primary ml-btn-block g-recaptcha" data-sitekey="${recaptchaSiteKey}" data-callback="onSubmitRecaptcha" data-action="${recaptchaAction}" type="submit">${layout.roleMsg("doRegister")}</button>
                <#else>
                    <input class="ml-btn ml-btn-primary ml-btn-block" type="submit" value="${layout.roleMsg("doRegister")}"/>
                </#if>
            </div>

            <p id="kc-form-options" class="ml-switch">
                <span class="ml-muted">${msg("ml.haveAccount")}</span>
                <a class="ml-link" href="${url.loginUrl}">${msg("ml.signIn")}</a>
            </p>
        </form>
        <script type="module" src="${url.resourcesPath}/js/passwordVisibility.js"></script>
    </#if>
</@layout.registrationLayout>

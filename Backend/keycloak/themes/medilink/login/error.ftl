<#import "template.ftl" as layout>
<@layout.registrationLayout displayMessage=false; section>
    <#if section = "header">
        ${msg("errorTitle")}
    <#elseif section = "form">
        <div id="kc-error-message" class="ml-message">
            <div class="ml-alert ml-alert-error" role="alert">
                <span class="ml-icon ml-icon-alert" aria-hidden="true"></span>
                <span class="ml-alert-text">${kcSanitize(message.summary)?no_esc}</span>
            </div>
            <#if !skipLink??>
                <#if client?? && client.baseUrl?has_content>
                    <a id="backToApplication" class="ml-btn ml-btn-primary ml-btn-block" href="${client.baseUrl}">${msg("backToApplication")}</a>
                <#else>
                    <p class="ml-muted">${msg("ml.errorFallback")}</p>
                </#if>
            </#if>
        </div>
    </#if>
</@layout.registrationLayout>

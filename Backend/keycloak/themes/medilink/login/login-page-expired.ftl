<#import "template.ftl" as layout>
<@layout.registrationLayout; section>
    <#if section = "header">
        ${msg("pageExpiredTitle")}
    <#elseif section = "subtitle">
        ${msg("ml.pageExpiredSub")}
    <#elseif section = "form">
        <div class="ml-message">
            <a id="loginRestartLink" class="ml-btn ml-btn-primary ml-btn-block" href="${url.loginRestartFlowUrl}">${msg("ml.pageExpiredRestart")}</a>
            <a id="loginContinueLink" class="ml-btn ml-btn-secondary ml-btn-block" href="${url.loginAction}">${msg("ml.pageExpiredContinue")}</a>
        </div>
    </#if>
</@layout.registrationLayout>

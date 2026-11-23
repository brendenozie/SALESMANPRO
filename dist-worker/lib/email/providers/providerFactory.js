"use strict";
/**
 * lib/email/providers/providerFactory.ts
 *
 * Factory for creating and instantiating IEmailProvider instances from resolved configurations.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProviderFactory = void 0;
const SmtpProvider_1 = require("./SmtpProvider");
const ResendProvider_1 = require("./ResendProvider");
const SendGridProvider_1 = require("./SendGridProvider");
const AwsSesProvider_1 = require("./AwsSesProvider");
const PostmarkProvider_1 = require("./PostmarkProvider");
class ProviderFactory {
    static createProvider(type, credentials) {
        switch (type) {
            case "SMTP": {
                if (!credentials.host) {
                    throw new Error("SMTP provider requires a valid host");
                }
                return new SmtpProvider_1.SmtpProvider({
                    host: credentials.host,
                    port: credentials.port || 587,
                    secure: credentials.secure,
                    username: credentials.username,
                    password: credentials.password,
                });
            }
            case "RESEND": {
                if (!credentials.apiKey) {
                    throw new Error("Resend provider requires an apiKey");
                }
                return new ResendProvider_1.ResendProvider(credentials.apiKey);
            }
            case "SENDGRID": {
                if (!credentials.apiKey) {
                    throw new Error("SendGrid provider requires an apiKey");
                }
                return new SendGridProvider_1.SendGridProvider(credentials.apiKey);
            }
            case "AWS_SES": {
                const accessKeyId = credentials.accessKeyId || credentials.username;
                const secretAccessKey = credentials.secretAccessKey || credentials.apiKey || credentials.password;
                if (!accessKeyId || !secretAccessKey) {
                    throw new Error("AWS SES provider requires accessKeyId and secretAccessKey");
                }
                return new AwsSesProvider_1.AwsSesProvider({
                    region: credentials.region || process.env.AWS_SES_REGION || "us-east-1",
                    accessKeyId,
                    secretAccessKey,
                });
            }
            case "POSTMARK": {
                const serverToken = credentials.serverToken || credentials.apiKey;
                if (!serverToken) {
                    throw new Error("Postmark provider requires a serverToken / apiKey");
                }
                return new PostmarkProvider_1.PostmarkProvider(serverToken);
            }
            default:
                throw new Error(`Unsupported email provider type: ${type}`);
        }
    }
}
exports.ProviderFactory = ProviderFactory;

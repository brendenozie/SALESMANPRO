with open("/var/www/salesmanpro/shared/.env", "r") as f:
    lines = f.readlines()

new_lines = []
for l in lines:
    if l.strip() == "OPENAI_API_KEY=":
        new_lines.append("# OPENAI_API_KEY=\n")
    elif l.strip() == "WHATSAPP_AI_MODEL=gpt-5.6-luna":
        new_lines.append("WHATSAPP_AI_MODEL=gpt-4o-mini\n")
    else:
        new_lines.append(l)

with open("/var/www/salesmanpro/shared/.env", "w") as f:
    f.writelines(new_lines)

print("UPDATED_SERVER_ENV_SUCCESS")


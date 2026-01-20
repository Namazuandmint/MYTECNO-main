import re

# Read the file
with open(r'c:\Users\S065\Desktop\進級制作関連フォルダ\MYTEC\server.ts', 'r', encoding='utf-8') as f:
    content = f.read()

# 1. Update body parser limit (line 18)
content = content.replace(
    "app.use(express.json());",
    "app.use(express.json({ limit: '50mb' }));\napp.use(express.urlencoded({ limit: '50mb', extended: true }));"
)

# 2. Update existing employee check to use 'skipped' status
content = content.replace(
    "results.push({ employeeId, status: 'error', message: 'この社員番号は既に登録されています。' });",
    "results.push({ employeeId, status: 'skipped', message: '既に登録済みの社員です' });"
)

# 3. Find and remove duplicate batch endpoints
# Count occurrences
batch_endpoint_pattern = r"app\.post\('/api/admin/users/batch'"
matches = list(re.finditer(batch_endpoint_pattern, content))
print(f"Found {len(matches)} batch endpoints at positions: {[m.start() for m in matches]}")

if len(matches) == 3:
    # Find the second and third endpoints and remove them
    # We need to find the complete endpoint blocks
    lines = content.split('\n')
    
    # Find line numbers for each endpoint
    endpoint_lines = []
    for i, line in enumerate(lines):
        if "app.post('/api/admin/users/batch'" in line:
            endpoint_lines.append(i)
    
    print(f"Endpoints found at lines: {endpoint_lines}")
    
    if len(endpoint_lines) == 3:
        # Remove from the second endpoint to just before the third
        # Then remove the third endpoint
        # This is complex, so let's use a different approach
        
        # Split content by the batch endpoint
        parts = content.split("app.post('/api/admin/users/batch'")
        
        if len(parts) == 4:  # Original + 3 endpoints = 4 parts
            # Keep first part + first endpoint, skip second and third endpoints
            # Find the end of first endpoint (look for the next app.post or app.get)
            first_endpoint = parts[1]
            
            # Find where first endpoint ends (next route definition or end of file)
            end_marker = None
            for marker in ["// パスワード変更リクエスト", "app.post('/api/users/request-password-change'"]:
                if marker in first_endpoint:
                    end_idx = first_endpoint.index(marker)
                    end_marker = marker
                    break
            
            if end_marker:
                # Reconstruct: part[0] + "app.post..." + first_endpoint up to end_marker + end_marker + rest
                # Find the part after all three endpoints
                last_part_start = content.rfind(end_marker)
                last_part = content[last_part_start:]
                
                # Reconstruct
                content = parts[0] + "app.post('/api/admin/users/batch'" + first_endpoint[:end_idx] + last_part

# Write the file
with open(r'c:\Users\S065\Desktop\進級制作関連フォルダ\MYTEC\server.ts', 'w', encoding='utf-8') as f:
    f.write(content)

print("✅ server.ts updated successfully")

# Deploy EBCE D&D Bot Module to The Forge

Use this workflow to push your local module changes to The Forge so Foundry loads the updated code (reach fixes, distance logic, etc.).

## Quick steps

1. **Create the deploy zip**  
   Run the `Deploy module to Forge.bat` script in this folder, or manually zip the `foundry-module\ebce-dd-bot` folder.

2. **Open Forge Games Configuration**  
   Go to [forge-vtt.com/setup](https://forge-vtt.com/setup) → **Games Configuration**.

3. **Summon Import Wizard**  
   In **Table Tools**, click **"Summon Import Wizard"**.

4. **Disable Bazaar install**  
   Turn **off** the toggle: **"Install found packages from the Bazaar"**  
   This prevents the official/old version from overwriting your modified module.

5. **Upload your module**  
   - Click **Browse**
   - Choose the `ebce-dd-bot-deploy.zip` file (created in step 1)
   - Click **Analyze**
   - Complete the wizard

6. **Restart Foundry**  
   From **Games Configuration**, use **Stop** and then **Start** for your Foundry server so it picks up the new module files.

7. **Reload your game**  
   Refresh or rejoin the world so the updated module runs.

---

## Optional: Lock the module on Bazaar

If ebce-dd-bot ever appears in the Bazaar, you can **lock** it so Forge does not prompt you to update to a different version and overwrite your custom one.

---

## Troubleshooting

- **Changes don’t show up**  
  Ensure you restarted Foundry and reloaded the world. Try a hard refresh (Ctrl+F5) in the game tab.

- **Import Wizard picks the wrong thing**  
  The zip must contain the `ebce-dd-bot` folder at the root, with `module.json` inside it. The deploy script builds this structure automatically.

- **Module stops working**  
  Verify `ebce-dd-bot` is still enabled in the world’s **Manage Modules** menu.

const { chromium } = require('playwright-core');
const { encode } = require('next-auth/jwt');
const dotenv = require('dotenv');
const fs = require('fs');
const path = require('path');

const envConfig = dotenv.parse(fs.readFileSync('.env'));
const secret = envConfig.NEXTAUTH_SECRET;

const recordingsDir = 'c:\\Users\\Brenden\\Desktop\\SalesForce\\SalesmanPro-Marketing\\03-Screen-Recordings';

async function recordPOSSession() {
  const token = await encode({
    token: {
      id: '68f1e945dcb9542a6b0a08eb',
      sub: '68f1e945dcb9542a6b0a08eb',
      name: 'Brenden Odhiambo',
      email: 'brendenozie@gmail.com',
      role: 'ADMIN',
      emailVerified: true,
      isActive: true,
      companyId: '6825c2c7969ab9f16f620f67',
      hasTenantAccess: true,
    },
    secret,
    maxAge: 30 * 24 * 60 * 60,
  });

  const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const browser = await chromium.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  // Vertical 9:16 context (1080 x 1920)
  const context = await browser.newContext({
    viewport: { width: 1080, height: 1920 },
    deviceScaleFactor: 1,
    recordVideo: {
      dir: recordingsDir,
      size: { width: 1080, height: 1920 }
    }
  });

  await context.addCookies([
    {
      name: 'next-auth.session-token',
      value: token,
      domain: 'localhost',
      path: '/',
      httpOnly: true,
      secure: false,
      sameSite: 'Lax',
    }
  ]);

  const page = await context.newPage();
  console.log('Navigating to StorePOS...');
  await page.goto('http://localhost:3000/admin/duka-yangu/storepos', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(3000);

  // 1. Operator Auth & Unlock Terminal
  const continueBtn = page.locator('button:has-text("Continue as")').first();
  if (await continueBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
    console.log('Unlocking operator shift as Brenden Odhiambo...');
    await continueBtn.hover();
    await page.waitForTimeout(500);
    await continueBtn.click();
    await page.waitForTimeout(1000);

    const zeroFloatBtn = page.locator('button:has-text("Start with 0.00 Float"), button:has-text("Confirm & Open Shift")').first();
    if (await zeroFloatBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      console.log('Opening register float...');
      await zeroFloatBtn.hover();
      await page.waitForTimeout(500);
      await zeroFloatBtn.click();
      await page.waitForTimeout(2000);
    }
  }

  // 2. Wait for products
  await page.waitForSelector('text=Bose SoundLink', { timeout: 15000 });
  console.log('Products displayed. Starting demonstration sequence...');
  await page.waitForTimeout(2000);

  // 3. Add Item 1: Bose SoundLink Revolve+
  const boseCard = page.locator('text=Bose SoundLink').first();
  const boseBox = await boseCard.boundingBox();
  if (boseBox) {
    await page.mouse.move(boseBox.x + boseBox.width / 2, boseBox.y + boseBox.height / 2, { steps: 25 });
    await page.waitForTimeout(600);
    await boseCard.click();
    console.log('Added Bose SoundLink to cart');
    await page.waitForTimeout(1500);
  }

  // 4. Add Item 2: Bata Safari Boots
  const bataCard = page.locator('text=Bata Safari').first();
  const bataBox = await bataCard.boundingBox();
  if (bataBox) {
    await page.mouse.move(bataBox.x + bataBox.width / 2, bataBox.y + bataBox.height / 2, { steps: 25 });
    await page.waitForTimeout(600);
    await bataCard.click();
    console.log('Added Bata Safari Boots to cart');
    await page.waitForTimeout(1800);
  }

  // 5. Add Item 3: Biscuit for impulse item
  const biscuitCard = page.locator('text=Biscuit').first();
  if (await biscuitCard.isVisible().catch(() => false)) {
    const bisBox = await biscuitCard.boundingBox();
    if (bisBox) {
      await page.mouse.move(bisBox.x + bisBox.width / 2, bisBox.y + bisBox.height / 2, { steps: 20 });
      await page.waitForTimeout(400);
      await biscuitCard.click();
      console.log('Added Biscuit to cart');
      await page.waitForTimeout(1500);
    }
  }

  // 6. Review Cart & Click Checkout
  const checkoutBtn = page.locator('button:has-text("Checkout"), button:has-text("Charge"), button:has-text("Pay")').last();
  const chkBox = await checkoutBtn.boundingBox();
  if (chkBox) {
    await page.mouse.move(chkBox.x + chkBox.width / 2, chkBox.y + chkBox.height / 2, { steps: 25 });
    await page.waitForTimeout(1000);
    console.log('Clicking Checkout button...');
    await checkoutBtn.click();
    await page.waitForTimeout(2000);
  }

  // 7. Select Cash or M-Pesa in Payment Modal
  const mpesaOrCashBtn = page.locator('button:has-text("Cash"), button:has-text("M-Pesa"), button:has-text("Card")').first();
  if (await mpesaOrCashBtn.isVisible({ timeout: 4000 }).catch(() => false)) {
    const payBox = await mpesaOrCashBtn.boundingBox();
    if (payBox) {
      await page.mouse.move(payBox.x + payBox.width / 2, payBox.y + payBox.height / 2, { steps: 20 });
      await page.waitForTimeout(800);
      await mpesaOrCashBtn.click();
      console.log('Selected Payment Method');
      await page.waitForTimeout(2000);
    }
  }

  // Take screenshot of completed payment modal
  const paymentScreenshot = 'c:\\Users\\Brenden\\Desktop\\SalesForce\\SalesmanPro-Marketing\\04-Screenshots\\hero-checkout-modal-vertical.png';
  await page.screenshot({ path: paymentScreenshot });
  console.log('Saved hero-checkout-modal-vertical.png');

  await page.waitForTimeout(3000);

  // Close page and context to flush video to disk
  await page.close();
  await context.close();
  await browser.close();

  // Find the newly recorded video file
  const files = fs.readdirSync(recordingsDir).filter(f => f.endsWith('.webm'));
  files.sort((a, b) => fs.statSync(path.join(recordingsDir, b)).mtimeMs - fs.statSync(path.join(recordingsDir, a)).mtimeMs);
  if (files.length > 0) {
    const latestVideo = path.join(recordingsDir, files[0]);
    const targetName = path.join(recordingsDir, 'RAW_STOREPOS_VERTICAL_1080x1920.webm');
    fs.copyFileSync(latestVideo, targetName);
    const size = fs.statSync(targetName).size;
    console.log(`Master recording saved: ${targetName} (${size} bytes)`);
  }
}

recordPOSSession().catch(console.error);

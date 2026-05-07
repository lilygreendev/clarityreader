const APP_URL = "https://clarityreader.app/app";

document.getElementById("readPage").addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.url) {
    const url = `${APP_URL}?url=${encodeURIComponent(tab.url)}`;
    chrome.tabs.create({ url });
    window.close();
  }
});

document.getElementById("readSelection").addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;

  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => window.getSelection()?.toString() || "",
  });

  if (result) {
    const url = `${APP_URL}?text=${encodeURIComponent(result)}`;
    chrome.tabs.create({ url });
    window.close();
  }
});

document.getElementById("openApp").addEventListener("click", () => {
  chrome.tabs.create({ url: APP_URL });
  window.close();
});

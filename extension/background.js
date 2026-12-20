// The selected text is passed privately through extension messaging, never a URL.
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message.type !== 'read-selection' || typeof message.text !== 'string') return;
  chrome.tabs.create({ url: 'https://clarityreader.app/app' }, tab => {
    const listener = (id, change) => {
      if (id !== tab.id || change.status !== 'complete') return;
      chrome.tabs.onUpdated.removeListener(listener);
      chrome.scripting.executeScript({ target: { tabId: id }, func: text => {
        sessionStorage.setItem('clearread-draft', text);
        window.location.reload();
      }, args: [message.text] }).then(() => reply({ success: true }), () => reply({ success: false }));
    };
    chrome.tabs.onUpdated.addListener(listener);
  });
  return true;
});

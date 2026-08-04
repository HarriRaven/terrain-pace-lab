(() => {
  const source = new URL("tpl-shared-processor.browser.mjs?v=0.3.1", document.currentScript.src);
  window.TPLSharedProcessorReady = import(source.href).then((module) => {
    window.TPLSharedProcessor = module;
    return module;
  });
})();

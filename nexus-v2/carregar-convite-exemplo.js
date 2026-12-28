/* Só em localhost: junta o exemplo de dev/ a esta tela. */
(function () {
  var host = location.hostname;
  if (host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host === "::1") {
    document.write('<script src="dev/convite-exemplo.js"><\/script>');
  }
})();

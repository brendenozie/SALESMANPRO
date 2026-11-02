using SalesmanProDesktop.Views;
using System.Windows;

namespace SalesmanProDesktop
{
    public partial class App : Application
    {
        protected override void OnStartup(StartupEventArgs e)
        {
            // Create the main window
            MainWindow = new MainWindow();

            // Show the main window
            MainWindow.Show();

            base.OnStartup(e);
        }
    }
}
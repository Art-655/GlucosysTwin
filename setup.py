from setuptools import setup, find_packages

setup(
    name="glucosysTwin",
    version="1.0.0",
    author="Arunraj Tawalke",
    author_email="arunrajtawalke@gmail.com",
    description="Glucose Intelligence Platform for 2-hour glycemic excursion forecasting and counterfactual simulation",
    packages=find_packages(include=["src", "src.*"]),
)
